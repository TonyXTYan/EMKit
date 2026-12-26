// QMKit selects a library around each call. EMKit labs import their physics directly.
export const within = (library, f) => f();
