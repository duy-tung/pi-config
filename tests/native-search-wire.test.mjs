import test from "node:test";
import { checkNativeSearch } from "./native-search-case.mjs";

const root = process.env.PI_CONFIG_TEST_ROOT;
test("web_search chỉ dùng native search của Claude; fetch_content tải thẳng, lỗi thì dùng web_fetch của Claude", { skip: !root, timeout: 120000 },
  () => checkNativeSearch({root, retrievalOnly: false}));
