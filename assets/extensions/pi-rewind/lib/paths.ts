import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const UNICODE_SPACES = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/gu;

/**
 * Các cách viết mà read, edit, grep, find và ls của Pi thử lần lượt tới khi thấy file (readCandidates trong
 * path-utils.js của Pi, không được export): như được viết, tên ảnh chụp màn hình của macOS, dấu tách rời (NFD), dấu
 * nháy cong, rồi lặp lại với khoảng trắng thường. tests/tool-paths.test.mjs so với Pi đang cài.
 */
function spellings(value: string): string[] {
  const variants = (text: string) => {
    const decomposed = text.normalize("NFD");
    return [text, text.replace(/ (AM|PM)\./giu, "\u202F$1."), decomposed, text.replaceAll("'", "\u2019"), decomposed.replaceAll("'", "\u2019")];
  };
  return [...variants(value), ...variants(value.replace(UNICODE_SPACES, " "))];
}

/** Có mục ở đường dẫn này. Như Pi: không đọc được thì vẫn là có, tool dừng ở đó và báo lỗi. */
function present(file: string): boolean {
  try {
    fs.lstatSync(file);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
}

/** Đường dẫn trong cwd, đúng như được viết: chỉ mở rộng ~ và file:// (resolveToCwd của Pi từ 1.11). */
function place(input: string, cwd: string): string {
  let value = input;
  if (process.platform === "win32") {
    const drive = value.match(/^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/(.*))?$/iu);
    if (drive && !value.includes("\\")) value = `${drive[1].toUpperCase()}:\\${drive[2]?.replaceAll("/", "\\") ?? ""}`;
  }
  if (value === "~") value = os.homedir();
  else if (value.startsWith("~/") || (process.platform === "win32" && value.startsWith("~\\"))) value = path.join(os.homedir(), value.slice(2));
  else if (value.startsWith("file://")) value = fileURLToPath(value);
  return path.resolve(cwd, value);
}

/** Mọi chỗ Pi tìm một file có sẵn, theo thứ tự. */
export function writtenCandidates(input: string, cwd: string): string[] {
  const value = input.startsWith("file://") ? fileURLToPath(input) : input;
  return [...new Set(spellings(value).map((item) => place(item, cwd)))];
}

/** File mà tool của Pi sẽ ghi: write tạo đúng tên được viết; edit (`lookup`) lấy cách viết đầu tiên có file. */
export function resolveToolPath(input: unknown, cwd: string, lookup = false): string | undefined {
  if (typeof input !== "string" || !input.length) return undefined;
  return (lookup ? writtenCandidates(input, cwd).find(present) : undefined) ?? place(input, cwd);
}
