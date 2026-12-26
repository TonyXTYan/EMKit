// The only backend here runs JavaScript in the current thread.
export const JS = Object.freeze({ id: "js", library: null, device: null, why: null });
export const backend = () => JS;
