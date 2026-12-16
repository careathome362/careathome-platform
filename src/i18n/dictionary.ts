import { en } from "./messages/en";
import { makeI18n } from "./translate";

/** The app's wording helpers (server code, browser code and tests). */
export const i18n = makeI18n(en);
