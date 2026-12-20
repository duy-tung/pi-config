import test from "node:test";
import { checkNativeSearch } from "./native-search-case.mjs";

const root = process.env.PI_CONFIG_TEST_ROOT;
test("retrievalOnly không gọi Anthropic khi tìm kiếm hay khi tải trang bị lỗi", { skip: !root, timeout: 120000 },
  () => checkNativeSearch({root, retrievalOnly: true}));
