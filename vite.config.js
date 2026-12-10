import { defineConfig } from "vite";
// 상대 주소로 빌드해서 어느 폴더 주소(/climb/ 등)에 올려도 그대로 동작한다.
export default defineConfig({ base: "./" });
