import { useEffect, useRef } from 'react';
import * as PlayerController from '../../services/music/YouTubePlayerController';

/**
 * Initializes the dual HTML5 Audio player system.
 * No visible DOM elements needed — audio plays via Audio API.
 * Must be mounted at the app root to persist across navigation.
 */
export const YouTubeEmbed: React.FC = () => {
    const initialized = useRef(false);

    useEffect(() => {
        if (initialized.current) return;
        initialized.current = true;

        PlayerController.initPlayers('', '')
            .then(() => console.log('[YouTubeEmbed] Audio players initialized ✓'))
            .catch((err) => {
                console.error('[YouTubeEmbed] Failed to initialize players:', err);
            });

        return () => {
            PlayerController.destroyPlayers();
            initialized.current = false;
        };
    }, []);

    // No DOM needed for HTML5 Audio
    return null;
};
