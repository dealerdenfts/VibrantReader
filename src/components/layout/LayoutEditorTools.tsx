import React from 'react';
import { useLayoutStore } from '../../store/useLayoutStore';
import { Settings, Save } from 'lucide-react';

export const LayoutEditorTools: React.FC = () => {
    const isEditMode = useLayoutStore(s => s.isEditMode);
    const setEditMode = useLayoutStore(s => s.setEditMode);
    const positions = useLayoutStore(s => s.positions);

    const handleCopy = () => {
        const text = JSON.stringify(positions, null, 2);
        navigator.clipboard.writeText(text);
        alert('Positions copiées dans le presse-papier !');
    };

    return (
        <div className="fixed bottom-4 left-4 z-[9999] flex flex-col gap-2">
            {isEditMode && (
                <div className="bg-zinc-900 border border-zinc-700 p-4 rounded-xl shadow-2xl text-xs font-mono w-64 max-h-64 overflow-auto">
                    <div className="flex justify-between items-center mb-2">
                        <span className="font-bold text-accent">Positions CSS</span>
                        <button onClick={handleCopy} className="text-zinc-400 hover:text-white"><Save size={14}/></button>
                    </div>
                    {Object.entries(positions).map(([id, pos]) => {
                        const top = pos?.top ?? 0;
                        const left = pos?.left ?? 0;
                        const width = pos?.width ?? 10;
                        const height = pos?.height ?? 10;
                        return (
                            <div key={id} className="mb-2 pb-2 border-b border-zinc-800 last:border-0 text-[10px]">
                                <span className="text-white font-bold">{id}</span><br/>
                                <span className="text-zinc-400">
                                    left-[{left.toFixed(2)}%] top-[{top.toFixed(2)}%]<br/>
                                    w-[{width.toFixed(2)}%] h-[{height.toFixed(2)}%]
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
            
            <button 
                onClick={() => setEditMode(!isEditMode)}
                className={`p-3 rounded-full flex items-center justify-center shadow-lg transition-all ${isEditMode ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white'}`}
                title="Mode Édition du Layout"
            >
                <Settings size={20} />
            </button>
        </div>
    );
};
