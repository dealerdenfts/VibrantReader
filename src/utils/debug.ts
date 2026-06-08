/** Dev-only logging — stripped from production builds via dead-code elimination. */
export const debugLog = (...args: unknown[]): void => {
    if (import.meta.env.DEV) {
        console.log(...args);
    }
};

export const debugWarn = (...args: unknown[]): void => {
    if (import.meta.env.DEV) {
        console.warn(...args);
    }
};
