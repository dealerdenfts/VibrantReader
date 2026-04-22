import React from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { useLocation } from 'react-router-dom';
import { LayoutEditorTools } from './LayoutEditorTools';

export const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const location = useLocation();
    const isPixelLayout = location.pathname === '/' || location.pathname === '/library';
    const bgImage = location.pathname === '/library' ? './assets/ui/bg-library.png' : './assets/ui/bg-main3.png';

    if (isPixelLayout) {
        return (
            <div className="min-h-screen w-screen bg-oled text-white flex items-center justify-center overflow-hidden font-pixel relative">
                <div
                    id="pixel-art-container"
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
                    style={{
                        width: '100vw',
                        height: '100vh',
                        backgroundImage: `url('${bgImage}')`,
                        backgroundSize: '100% 100%',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'no-repeat'
                    }}
                >
                    <Sidebar />
                    <div className="absolute inset-0 z-10 pointer-events-none">
                        {children}
                    </div>
                </div>
                <LayoutEditorTools />
            </div>
        );
    }

    // Default layout for other pages (like ReaderPage)
    return (
        <div className="min-h-screen bg-oled text-white flex overflow-hidden">
            <Sidebar />
            <div className="flex-1 ml-20 flex flex-col relative w-[calc(100%-5rem)] h-screen overflow-y-auto custom-scroll">
                <Topbar />
                <main className="flex-1 px-10 pt-28 pb-12">
                    {children}
                </main>
            </div>
        </div>
    );
};
