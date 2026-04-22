import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LibraryItem } from '../../types/models';

interface CurrentlyReadingCarouselProps {
    items: LibraryItem[];
    onItemClick: (item: LibraryItem) => void;
}

export const CurrentlyReadingCarousel: React.FC<CurrentlyReadingCarouselProps> = ({ items, onItemClick }) => {
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const scrollLeft = () => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollBy({ left: -300, behavior: 'smooth' });
        }
    };

    const scrollRight = () => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollBy({ left: 300, behavior: 'smooth' });
        }
    };

    if (!items || items.length === 0) return null;

    return (
        <div className="relative group w-full h-full flex items-center">
            <button
                onClick={scrollLeft}
                className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-6 z-30 p-2 bg-[#5c4575] border-2 border-[#2a1b38] rounded-full text-white shadow-[2px_2px_0_#000] opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#6c5585] hover:scale-110 active:scale-95"
            >
                <ChevronLeft className="w-6 h-6" />
            </button>

            <div
                ref={scrollContainerRef}
                className="flex overflow-x-auto gap-8 pb-4 px-2 w-full h-[90%] snap-x snap-mandatory no-scrollbar items-center"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
                {items.map((item) => {
                    const progress = item.progressPage && item.totalPages
                        ? Math.max(5, Math.round(((item.progressPage + 1) / item.totalPages) * 100))
                        : 5;

                    const coverUrl = item.coverBlob ? URL.createObjectURL(item.coverBlob) : undefined;

                    return (
                        <div
                            key={item.id}
                            onClick={() => onItemClick(item)}
                            className="relative flex-none h-[95%] aspect-[557/448] cursor-pointer group/card snap-start hover:-translate-y-2 transition-transform duration-300"
                        >
                            {/* Scroll Background */}
                            <div className="absolute inset-0 bg-[length:100%_100%] bg-center bg-no-repeat" style={{ backgroundImage: "url('./assets/ui/scroll-empty2.png')", filter: 'drop-shadow(5px 5px 10px rgba(0,0,0,0.6))' }}></div>

                            {/* Inner Content Positioned over the scroll */}
                            <div className="absolute top-[20%] bottom-[20%] left-[20%] right-[17%] flex flex-col justify-between z-10 -translate-x-[15px]">
                                <div className="w-full flex-1 flex flex-row gap-4 min-h-0 mb-3">
                                    {/* Cover Image on the left */}
                                    <div className="w-[40%] h-full border-[3px] border-[#3b2a1a] shadow-[4px_4px_0_#000] overflow-hidden bg-zinc-900 flex-shrink-0 z-20">
                                        {coverUrl && (
                                            <img src={coverUrl} alt="Cover" className="w-full h-full object-cover pixelated" />
                                        )}
                                    </div>

                                    {/* Info on the right */}
                                    <div className="flex-1 flex flex-col justify-start pt-2">
                                        <h3 className="font-bold text-[#3b2a1a] text-[13px] md:text-[14.5px] leading-tight line-clamp-5">
                                            {item.title}
                                        </h3>
                                    </div>
                                </div>

                                <div className="w-full mt-auto relative z-0">
                                    <div className="flex justify-between text-[#3b2a1a] text-[10.2px] md:text-[12.2px] font-bold mb-1.5 px-1">
                                        <span>Vol {item.volumeNumber || 1}</span>
                                        <span>Pg {item.progressPage !== undefined ? item.progressPage + 1 : 1}</span>
                                    </div>
                                    {/* Blue Progress Bar (pixel art style) */}
                                    <div className="w-full h-2 md:h-3 bg-[#8c7a6b] border-2 border-[#3b2a1a] shadow-[2px_2px_0_rgba(0,0,0,0.5)]">
                                        <div
                                            className="h-full bg-[#4a7a96] border-r-2 border-[#3b2a1a]"
                                            style={{ width: `${progress}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <button
                onClick={scrollRight}
                className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-6 z-30 p-2 bg-[#5c4575] border-2 border-[#2a1b38] rounded-full text-white shadow-[2px_2px_0_#000] opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#6c5585] hover:scale-110 active:scale-95"
            >
                <ChevronRight className="w-6 h-6" />
            </button>
        </div>
    );
};