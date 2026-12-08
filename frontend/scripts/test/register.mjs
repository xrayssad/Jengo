// Lets `node --test` load the app's TypeScript modules, which import siblings without an extension.
import { register } from "node:module";
register("./resolve.mjs", import.meta.url);
