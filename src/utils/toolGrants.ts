import type { ToolGrant, ToolGrantKey } from "../types";
import { parseJsonObject } from "./toolRecords";

/**
 * Tool grants: what a conversation may run without asking again. A grant names a tool and a target. The target is a
 * host for `web_fetch`, a folder for the file tools and `list_directory`, and "" (the whole tool) for every other tool.
 * Pure rules: the store keeps the grants and the services save them.
 */

/** What a tool's grant target is: a host, the folder that holds a file, a folder itself, or the whole tool. */
type ScopeKind = "host" | "file" | "folder" | "whole";

/** The tools that read or write a file: their grant covers the folder the file is in. */
const FILE_TOOLS: ReadonlySet<string> = new Set([
  "read_text_file",
  "write_text_file",
  "read_image",
]);

function scopeKindOf(toolName: string): ScopeKind {
  if (toolName === "web_fetch") return "host";
  if (FILE_TOOLS.has(toolName)) return "file";
  if (toolName === "list_directory") return "folder";
  return "whole";
}

const WINDOWS_DRIVE_PATH = /^[A-Za-z]:[\\/]/;
const WINDOWS_DRIVE_ROOT = /^[A-Za-z]:$/;
const UNC_PATH = /^\\\\[^\\/]+[\\/]+[^\\/]+/;
const TRAILING_SEPARATOR = /[\\/]$/;
/** Normalised forms only: `C:\` and `\\server\share` are roots, a folder inside them is not. */
const DRIVE_ROOT_FORM = /^[A-Za-z]:\\$/;
const SHARE_ROOT_FORM = /^\\\\[^\\]+\\[^\\]+$/;

/**
 * The grant target a call would be granted for: the host of a `web_fetch` URL, the folder that holds a file
 * (`read_text_file`, `write_text_file`, `read_image`), the folder itself (`list_directory`), or "" for any other tool.
 * Null when the call cannot be scoped safely: a `web_fetch` URL that is not http(s), a path that is relative or has
 * a `..` segment, or a file path that names a folder. A null target offers no conversation grant.
 */
export function grantTargetOf(toolName: string, argumentsJson: string): string | null {
  const kind = scopeKindOf(toolName);
  if (kind === "whole") return "";
  const args = parseJsonObject(argumentsJson);
  const value = args?.[kind === "host" ? "url" : "path"];
  if (typeof value !== "string") return null;
  switch (kind) {
    case "host":
      return hostOf(value);
    case "file":
      return folderOfFile(value);
    case "folder":
      return normalizePath(value);
  }
}

/**
 * True when a grant lets a call through. The tool names must be equal. A grant for the whole tool ("") covers every
 * call of it. Otherwise a host must equal the grant's host (a subdomain is another host), and a folder must equal the
 * grant's folder or lie inside it, compared on whole path segments (`C:\docs` does not cover `C:\docs-private`).
 */
export function grantCovers(
  grant: ToolGrant,
  toolName: string,
  callTarget: string | null,
): boolean {
  if (grant.toolName !== toolName) return false;
  if (grant.target === "") return true;
  if (callTarget === null || callTarget === "") return false;
  switch (scopeKindOf(toolName)) {
    case "host":
      return grant.target.toLowerCase() === callTarget.toLowerCase();
    case "file":
    case "folder":
      return isInsideFolder(callTarget, grant.target);
    case "whole":
      return false;
  }
}

/**
 * The text of a grant for the approval dialog and the revoke list: "Allow example.com for this chat", "Allow the folder
 * C:\Users\me\docs for this conversation", or "Allow <tool> for this chat" for the whole tool. `toolTitle` is the
 * tool's name as the app shows it.
 */
/** The approval dialog's button that keeps the grant for the chat. The call's target is shown above it, so the label stays short. */
export function grantButtonLabel(inDispatch: boolean): string {
  return inDispatch ? "Allow for this conversation" : "Allow for this chat";
}

export function grantLabel(
  toolName: string,
  target: string,
  toolTitle: string,
  inDispatch: boolean,
): string {
  const scope = inDispatch ? "for this conversation" : "for this chat";
  if (target === "") return `Allow ${toolTitle} ${scope}`;
  if (scopeKindOf(toolName) === "host") return `Allow ${target} ${scope}`;
  return `Allow the folder ${target} ${scope}`;
}

/** Whether two grants are the same grant: the same conversation, tool and target. */
export function sameGrant(a: ToolGrantKey, b: ToolGrantKey): boolean {
  return a.sessionId === b.sessionId && a.toolName === b.toolName && a.target === b.target;
}

/** The grants of each conversation, by session id. A conversation with none has no entry. */
export type GrantsBySession = Record<string, ToolGrant[]>;

/** The grants with one more added. The same map when the grant is already there. */
export function addGrantTo(grants: GrantsBySession, grant: ToolGrant): GrantsBySession {
  const own = grants[grant.sessionId] ?? [];
  if (own.some((item) => sameGrant(item, grant))) return grants;
  return { ...grants, [grant.sessionId]: [...own, grant] };
}

/** The grants with one removed. The same map when no grant matches; a conversation left with none loses its entry. */
export function removeGrantFrom(grants: GrantsBySession, key: ToolGrantKey): GrantsBySession {
  const own = grants[key.sessionId] ?? [];
  const rest = own.filter((item) => !sameGrant(item, key));
  if (rest.length === own.length) return grants;
  if (rest.length > 0) return { ...grants, [key.sessionId]: rest };
  const { [key.sessionId]: _removed, ...others } = grants;
  return others;
}

/** The loaded grants added to the ones already in the map. A grant already there is kept once. */
export function withLoadedGrants(grants: GrantsBySession, loaded: ToolGrant[]): GrantsBySession {
  return loaded.reduce((current, grant) => addGrantTo(current, grant), grants);
}

/** The host of an http(s) URL, or null for any other text. */
function hostOf(raw: string): string | null {
  const url = parseUrl(raw);
  if (url === null) return null;
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url.hostname === "" ? null : url.hostname;
}

function parseUrl(raw: string): URL | null {
  try {
    return new URL(raw.trim());
  } catch {
    return null;
  }
}

/** The folder that holds a file, or null when the path is not a file path a folder can be taken from. */
function folderOfFile(raw: string): string | null {
  // A path that ends in a separator names a folder, so the folder that holds it is not the one the call reads.
  if (TRAILING_SEPARATOR.test(raw.trim())) return null;
  const path = normalizePath(raw);
  if (path === null || isRoot(path)) return null;
  return parentOf(path);
}

/**
 * An absolute path in one canonical form: `\` separators for a Windows path (drive or share), `/` for the rest, with no
 * repeated, trailing or `.` separators. Null for a relative path or one with a `..` segment.
 */
function normalizePath(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.split(/[\\/]+/).includes("..")) return null;
  if (WINDOWS_DRIVE_PATH.test(trimmed) || UNC_PATH.test(trimmed)) return normalizeWindows(trimmed);
  if (trimmed.startsWith("/")) return normalizePosix(trimmed);
  return null;
}

function normalizeWindows(path: string): string {
  const unified = path.replace(/\//g, "\\");
  const parts = unified.split("\\").filter((part) => part !== "" && part !== ".");
  if (unified.startsWith("\\\\")) return `\\\\${parts.join("\\")}`;
  const [drive = "", ...rest] = parts;
  return rest.length === 0 ? `${drive}\\` : `${drive}\\${rest.join("\\")}`;
}

function normalizePosix(path: string): string {
  const parts = path.split("/").filter((part) => part !== "" && part !== ".");
  return `/${parts.join("/")}`;
}

function isRoot(path: string): boolean {
  return path === "/" || DRIVE_ROOT_FORM.test(path) || SHARE_ROOT_FORM.test(path);
}

/** The folder above a normalised absolute path. Null when there is none (a root has no parent). */
function parentOf(path: string): string | null {
  const separator = path.startsWith("/") ? "/" : "\\";
  const index = path.lastIndexOf(separator);
  if (index < 0) return null;
  const head = path.slice(0, index);
  if (head === "") return "/";
  if (WINDOWS_DRIVE_ROOT.test(head)) return `${head}\\`;
  return head;
}

/** True when a normalised path is `folder` or lies inside it. Compared on whole segments, without case for Windows paths. */
function isInsideFolder(child: string, folder: string): boolean {
  const childKey = compareKey(child);
  const folderKey = compareKey(folder);
  const separator = isWindowsPath(folder) ? "\\" : "/";
  const prefix = folderKey.endsWith(separator) ? folderKey : `${folderKey}${separator}`;
  return childKey === folderKey || childKey.startsWith(prefix);
}

function isWindowsPath(path: string): boolean {
  return /^[A-Za-z]:\\/.test(path) || path.startsWith("\\\\");
}

/** The form two normalised paths compare in: Windows paths without case, the others as they are. */
function compareKey(path: string): string {
  return isWindowsPath(path) ? path.toLowerCase() : path;
}
