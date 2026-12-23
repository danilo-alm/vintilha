import { writeFileSync } from "node:fs";
import { tokensCss } from "../src/design/tokens-css";

writeFileSync(new URL("../src/app/tokens.css", import.meta.url), tokensCss());
