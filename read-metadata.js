
import { readMetadata } from "./metadata.js";

const file = process.argv[2] ?? "./media/sticker.webp";

try {
    const metadata = await readMetadata(file);

    console.log(
        JSON.stringify(metadata, null, 2)
    );
} catch (error) {
    console.error(error.message);
}
