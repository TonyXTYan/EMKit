// Keep the film writer available in a single offline script.
import { film as render, picture, recording } from "./film.js";

export const film = async () => ({ film: render, picture, recording });
