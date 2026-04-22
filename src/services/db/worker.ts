import sqlite3InitModule from '@sqlite.org/sqlite-wasm';

let db: any = null;

async function initDB() {
    if (db) return;

    const sqlite3 = await (sqlite3InitModule as any)({
        print: console.log,
        printErr: console.error,
    });

    if ('opfs' in sqlite3) {
        db = new sqlite3.oo1.OpfsDb('/vibrant_reader.sqlite3', 'c');
        console.log('OPFS is available, created/opened database successfully.');
    } else {
        console.warn('OPFS is not available. Using transient in-memory database.');
        db = new sqlite3.oo1.DB('/vibrant_reader.sqlite3', 'c');
    }

    // Schema Init
    db.exec(`
    CREATE TABLE IF NOT EXISTS Series (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS Volumes (
      id TEXT PRIMARY KEY,
      seriesId TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      volumeNumber REAL,
      sortOrder INTEGER NOT NULL,
      coverThumb BLOB,
      filePath TEXT NOT NULL UNIQUE,
      progressPage INTEGER DEFAULT 0,
      totalPages INTEGER DEFAULT 0,
      FOREIGN KEY(seriesId) REFERENCES Series(id)
    );
    CREATE TABLE IF NOT EXISTS Tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      volumeId TEXT NOT NULL,
      name TEXT NOT NULL,
      FOREIGN KEY(volumeId) REFERENCES Volumes(id)
    );
    CREATE INDEX IF NOT EXISTS idx_volumes_seriesId ON Volumes(seriesId);
    CREATE INDEX IF NOT EXISTS idx_volumes_filePath ON Volumes(filePath);
    CREATE INDEX IF NOT EXISTS idx_tags_volumeId ON Tags(volumeId);
    CREATE INDEX IF NOT EXISTS idx_tags_name ON Tags(name);
  `);

    // Migrations
    try {
        db.exec('ALTER TABLE Volumes ADD COLUMN totalPages INTEGER DEFAULT 0;');
    } catch (e) {
        // Ignore if column already exists
    }
    try {
        db.exec('ALTER TABLE Volumes ADD COLUMN lastReadAt INTEGER DEFAULT 0;');
    } catch (e) {
        // Ignore if column already exists
    }
}

self.onmessage = async (event) => {
    const { id, action, payload } = event.data;

    try {
        if (!db && action !== 'init') {
            throw new Error('Database not initialized. Call init() first.');
        }

        let result: any = null;

        switch (action) {
            case 'init':
                await initDB();
                break;

            // =========== READ OPERATIONS ===========

            case 'getSeries':
                result = db.exec({ sql: 'SELECT * FROM Series ORDER BY title', rowMode: 'object' });
                break;

            case 'getSeriesById': {
                const { seriesId } = payload;
                const rows = db.exec({
                    sql: 'SELECT * FROM Series WHERE id = ?',
                    bind: [seriesId],
                    rowMode: 'object'
                });
                result = rows.length > 0 ? rows[0] : null;
                break;
            }

            case 'getAllVolumes':
                result = db.exec({
                    sql: 'SELECT * FROM Volumes ORDER BY seriesId, sortOrder',
                    rowMode: 'object'
                });
                break;

            case 'getVolumesBySeriesId': {
                const { seriesId } = payload;
                result = db.exec({
                    sql: 'SELECT * FROM Volumes WHERE seriesId = ? ORDER BY sortOrder',
                    bind: [seriesId],
                    rowMode: 'object'
                });
                break;
            }

            case 'getVolumeByFilePath': {
                const { filePath } = payload;
                const rows = db.exec({
                    sql: 'SELECT * FROM Volumes WHERE filePath = ?',
                    bind: [filePath],
                    rowMode: 'object'
                });
                result = rows.length > 0 ? rows[0] : null;
                break;
            }

            case 'searchVolumes': {
                const { tags } = payload || {};
                if (tags && tags.length > 0) {
                    const tagsList = tags.map(() => '?').join(',');
                    const sql = `
                        SELECT v.* FROM Volumes v
                        JOIN Tags t ON v.id = t.volumeId
                        WHERE t.name IN (${tagsList})
                        GROUP BY v.id
                        HAVING COUNT(DISTINCT t.name) = ?
                        ORDER BY v.seriesId, v.sortOrder
                    `;
                    const bind = [...tags, tags.length];
                    result = db.exec({ sql, bind, rowMode: 'object' });
                } else {
                    result = db.exec({
                        sql: 'SELECT * FROM Volumes ORDER BY seriesId, sortOrder',
                        rowMode: 'object'
                    });
                }
                break;
            }

            case 'getVolumeCount': {
                const rows = db.exec({
                    sql: 'SELECT COUNT(*) as count FROM Volumes',
                    rowMode: 'object'
                });
                result = rows.length > 0 ? rows[0].count : 0;
                break;
            }

            case 'getCurrentlyReadingVolumes': {
                const tableInfo = db.exec({ sql: "PRAGMA table_info(Volumes)", rowMode: 'object' });
                const hasTotalPages = tableInfo.some((c: any) => c.name === 'totalPages');
                const hasLastReadAt = tableInfo.some((c: any) => c.name === 'lastReadAt');

                let whereClause = 'progressPage > 0';
                if (hasTotalPages) {
                    whereClause = '(progressPage > 0 OR totalPages > 0)';
                }

                let orderByClause = 'rowid DESC';
                if (hasLastReadAt) {
                    orderByClause = 'lastReadAt DESC, rowid DESC';
                }

                result = db.exec({
                    sql: `SELECT * FROM Volumes WHERE ${whereClause} ORDER BY ${orderByClause} LIMIT 20`,
                    rowMode: 'object'
                });
                break;
            }

            case 'getLastReadVolume': {
                const tableInfo = db.exec({ sql: "PRAGMA table_info(Volumes)", rowMode: 'object' });
                const hasTotalPages = tableInfo.some((c: any) => c.name === 'totalPages');
                const hasLastReadAt = tableInfo.some((c: any) => c.name === 'lastReadAt');

                let whereClause = 'progressPage > 0';
                if (hasTotalPages) {
                    whereClause = '(progressPage > 0 OR totalPages > 0)';
                }

                let orderByClause = 'rowid DESC';
                if (hasLastReadAt) {
                    orderByClause = 'lastReadAt DESC, rowid DESC';
                }

                const rows = db.exec({
                    sql: `SELECT * FROM Volumes WHERE ${whereClause} ORDER BY ${orderByClause} LIMIT 1`,
                    rowMode: 'object'
                });
                result = rows.length > 0 ? rows[0] : null;
                break;
            }

            // =========== WRITE OPERATIONS ===========

            case 'upsertSeries': {
                const { seriesId, title } = payload;
                db.exec({
                    sql: 'INSERT OR REPLACE INTO Series(id, title) VALUES(?, ?)',
                    bind: [seriesId, title]
                });
                break;
            }

            case 'upsertVolume': {
                const { volumeId, seriesId, type, title, volumeNumber, sortOrder, filePath } = payload;
                db.exec({
                    sql: `INSERT INTO Volumes(id, seriesId, type, title, volumeNumber, sortOrder, filePath)
                          VALUES(?, ?, ?, ?, ?, ?, ?)
                          ON CONFLICT(id) DO UPDATE SET
                            seriesId = excluded.seriesId,
                            type = excluded.type,
                            title = excluded.title,
                            volumeNumber = excluded.volumeNumber,
                            sortOrder = excluded.sortOrder,
                            filePath = excluded.filePath`,
                    bind: [volumeId, seriesId, type, title, volumeNumber, sortOrder, filePath]
                });
                break;
            }

            case 'updateCoverThumb': {
                const { volumeId, coverThumb } = payload;
                db.exec({
                    sql: 'UPDATE Volumes SET coverThumb = ? WHERE id = ?',
                    bind: [coverThumb, volumeId]
                });
                break;
            }

            case 'insertTags': {
                const { volumeId, tags } = payload;
                // Delete existing tags for this volume first to avoid duplicates
                db.exec({
                    sql: 'DELETE FROM Tags WHERE volumeId = ?',
                    bind: [volumeId]
                });
                for (const tag of tags) {
                    db.exec({
                        sql: 'INSERT INTO Tags(volumeId, name) VALUES(?, ?)',
                        bind: [volumeId, tag]
                    });
                }
                break;
            }

            case 'updateProgress': {
                const { volumeId, pageIndex, totalPages } = payload;
                const now = Date.now();
                
                const tableInfo = db.exec({ sql: "PRAGMA table_info(Volumes)", rowMode: 'object' });
                const hasTotalPages = tableInfo.some((c: any) => c.name === 'totalPages');
                const hasLastReadAt = tableInfo.some((c: any) => c.name === 'lastReadAt');

                let sql = 'UPDATE Volumes SET progressPage = ?';
                const bindParams: any[] = [pageIndex];

                if (hasTotalPages && totalPages !== undefined) {
                    sql += ', totalPages = ?';
                    bindParams.push(totalPages);
                }

                if (hasLastReadAt) {
                    sql += ', lastReadAt = ?';
                    bindParams.push(now);
                }

                sql += ' WHERE id = ?';
                bindParams.push(volumeId);

                db.exec({
                    sql: sql,
                    bind: bindParams
                });
                break;
            }

            case 'deleteVolume': {
                const { volumeId } = payload;
                db.exec({ sql: 'DELETE FROM Tags WHERE volumeId = ?', bind: [volumeId] });
                db.exec({ sql: 'DELETE FROM Volumes WHERE id = ?', bind: [volumeId] });
                break;
            }

            case 'deleteSeries': {
                const { seriesId } = payload;
                // Cascade: delete tags, then volumes, then series
                db.exec({
                    sql: 'DELETE FROM Tags WHERE volumeId IN (SELECT id FROM Volumes WHERE seriesId = ?)',
                    bind: [seriesId]
                });
                db.exec({ sql: 'DELETE FROM Volumes WHERE seriesId = ?', bind: [seriesId] });
                db.exec({ sql: 'DELETE FROM Series WHERE id = ?', bind: [seriesId] });
                break;
            }

            case 'clearAll': {
                db.exec('DELETE FROM Tags');
                db.exec('DELETE FROM Volumes');
                db.exec('DELETE FROM Series');
                break;
            }

            default:
                throw new Error(`Unknown action: ${action}`);
        }

        self.postMessage({ id, result });
    } catch (err: any) {
        self.postMessage({ id, error: err.message });
    }
};
