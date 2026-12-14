import { FileCategory, GameFile, GameFormatType, GameGroup, ParserOptions, ScanResult } from '../types';

// Standard standalone game file extensions
const GAME_EXTENSIONS = new Set([
  'nsp', 'xci', 'nsz', 'xcz',
  'pkg', 'exfat',
  'zip', 'rar', '7z',
  'iso', 'bin', 'exe',
  'cia', 'xapk', '3ds', 'nds', 'chd', 'rvz', 'gcm', 'vpk', 'wux', 'wud',
  'pbp', 'cso', 'dmg',
  'sfb', 'pup', 'sfo', 'edat', 'sdat', 'sprx', 'self', 'eboot', 'prx'
]);

// Standalone package/archive/ROM extensions (used to distinguish loose/package games from PS5 folder-format dumps)
const STANDALONE_GAME_EXTENSIONS = new Set([
  'nsp', 'xci', 'nsz', 'xcz',
  'pkg', 'exfat',
  'zip', 'rar', '7z',
  'iso', 'cia', 'xapk', '3ds', 'nds', 'chd', 'rvz', 'gcm', 'vpk', 'wux', 'wud',
  'pbp', 'cso', 'dmg'
]);

// Extensions commonly found inside PS5 folder-format game dumps
const PS5_FOLDER_DATA_EXTENSIONS = new Set([
  'bin', 'prx', 'sprx', 'self', 'elf', 'sfo', 'json',
  'pak', 'ucas', 'utoc', 'psarc', 'cpk', 'wad', 'rpf', 'forge',
  'dat', 'toc', 'cas', 'sb', 'img', 'wem', 'bnk', 'bk2', 'bik',
  'big', 'arc', 'ba2', 'bsa', 'assets', 'bundle', 'resource', 'obb', 'mpq', 'fsb', 'bank', 'ucp'
]);

// Unmistakable game-engine / console binary extensions (even without a "PS5" ancestor folder)
const STRONG_ENGINE_EXTENSIONS = new Set([
  'prx', 'sprx', 'self', 'ucas', 'utoc', 'psarc', 'pak', 'cpk', 'rpf', 'forge', 'sfo', 'ucp'
]);

// Helper to normalize folder/file tokens (lowercase, no accents, collapsed spaces)
export function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Check if filename is a multi-part archive continuation (e.g. .part2.rar, .r00, .z01, .zip.002)
export function isMultiPartArchiveExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return (
    /\.(?:r\d{2}|z\d{2})$/i.test(lower) ||
    /\.(?:zip|rar|7z)\.\d{3}$/i.test(lower) ||
    /\.part\d+\.(?:rar|zip|7z)$/i.test(lower)
  );
}

// Check if file is a continuation part (.part2.rar, _part02.rar, (Part 2), .r00+, .z01+, .002+, Disc 2+)
// Note: Does NOT match game titles like "The Last of Us Part 2.rar"
export function isContinuationPartFile(filename: string): boolean {
  const lower = filename.toLowerCase();

  // Explicit archive multi-part: .part2.rar, .part02.zip, _part2.rar, (part 2), [part 2]
  const dotPartMatch = lower.match(/(?:\.|_)part[-_.]?0*(\d+)(?:\.(?:rar|zip|7z)|$)/i);
  if (dotPartMatch && parseInt(dotPartMatch[1], 10) >= 2) return true;

  const bracketPartMatch = lower.match(/[\[\(](?:part|parte)\s*0*(\d+)[\]\)]/i);
  if (bracketPartMatch && parseInt(bracketPartMatch[1], 10) >= 2) return true;

  if (/\.(?:r\d{2}|z\d{2})$/i.test(lower)) return true;

  const splitNumMatch = lower.match(/\.(?:zip|rar|7z)\.0*(\d+)$/i);
  if (splitNumMatch && parseInt(splitNumMatch[1], 10) >= 2) return true;

  const discMatch = lower.match(/(?:^|[-_.\s\(\[])(?:disc|disco|cd|dvd)[-_.\s]*0*(\d+)(?:[-_.\s\)\]]|$)/i);
  if (discMatch && parseInt(discMatch[1], 10) >= 2) return true;

  return false;
}

// Helper to format bytes to readable size
export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Tamanho desconhecido';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(i >= 3 ? 2 : 1)} ${units[i]}`;
}

const UPPERCASE_WORDS = new Set([
  'hd', 'vr', 'dlc', 'ii', 'iii', 'iv', 'vi', 'vii', 'viii', 'ix', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi',
  'ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psp', 'rpg', 'fps', 'nba', 'wwe', 'ufc', 'nhl', 'mlb', 'fifa',
  'gta', 'nfs', 'dmc', 'mk', 're', 'ff', 'cod', 'mw', 'mw2', 'mw3', 'goty', 'dx', 'ex', '3d', '2d', 'remastered'
]);

const LOWERCASE_CONNECTORS = new Set([
  'of', 'the', 'and', 'in', 'on', 'at', 'to', 'for', 'with', 'a', 'an',
  'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'para', 'com'
]);

// Helper to clean game name from raw folder or filename
export function cleanGameTitle(rawName: string): string {
  let name = rawName.trim();

  // Remove multi-part archive suffixes first (.zip.001, .part01.rar, .r00, .z01)
  name = name.replace(/\.(?:zip|rar|7z)\.\d{3}$/i, '');
  name = name.replace(/\.part\d+\.(?:rar|zip|7z)$/i, '');
  name = name.replace(/\.(?:r\d{2}|z\d{2})$/i, '');

  // Remove standard file extension if present
  name = name.replace(/\.(?:nsp|xci|nsz|xcz|pkg|exfat|zip|rar|7z|iso|bin|exe|cia|3ds|nds|chd|rvz|gcm|vpk|wux|wud|pbp|cso|dmg|sfb|pup|sfo|elf|prx|sprx|self|pak)$/i, '');

  // Remove Sony PlayStation Content ID prefixes like UP9000-CUSA07408_00-00000000 or EP1004-PPSA01234_00-
  const withoutContentPrefix = name.replace(/^[A-Z]{2}\d{4}-(?:CUSA|PPSA|BLES|BLUS|BCES|BCUS|NPUB|NPEB)\d{5}_\d{2}-(?:0{4,})?/i, '');
  if (withoutContentPrefix.trim().length > 2) {
    name = withoutContentPrefix;
  }

  // Remove Sony app/version suffix like -A0100-V0100, -A0135-V0100-UPDATE
  name = name.replace(/[-_.\s]+A\d{4}[-_]V\d{4}.*$/i, '');

  // Remove PS3/PSP/PS Vita/PS4/PS5 serial IDs like [BLES01234], [CUSA00900], [PPSA01341], PPSA01341-app
  const withoutSerial = name
    .replace(/^\[?\(?(?:BLES|BLUS|BCES|BCUS|NPEB|NPUB|NPHA|NPHB|MRTC|CUSA|PPSA)[-_]?\d{4,5}(?:[-_](?:app|patch|base|data|\d{2}))?\)?\]?\s*[-_–—:\.]?\s*/gi, '')
    .replace(/[\[\(]?(?:BLES|BLUS|BCES|BCUS|NPEB|NPUB|NPHA|NPHB|MRTC|CUSA|PPSA)[-_]?\d{4,5}(?:[-_](?:app|patch|base|data|\d{2}))?[\]\)]?/gi, '');
  if (withoutSerial.replace(/[-_.\s\[\]\(\)]/g, '').length > 0) {
    name = withoutSerial;
  }

  // Remove common Switch/PS4/PS5 title IDs and bracketed metadata tags
  name = name.replace(/\[[a-f0-9]{16}\]/gi, '');
  name = name.replace(/[\[\(](?:UPD|UPDATE|DLC|BASE|FPKG|PKG|EXFAT|DUMP|BACKPORT|FIX(?:\s*[\d.\-]+)?|PT[-_\s]?BR|PTBR|DUB|DUBLADO|LEG|LEGENDADO|USA|EUR|JPN|ASIA|WORLD|UNK|PS4|PS5|PS3|SWITCH|FW\s*[\d.\-]+|v\d+|v?[\d\.]+)[\]\)]/gi, '');
  name = name.replace(/[\[\(](?:Update|Patch|DLC|Fix|Backport)\s+[^\]\)]*[\]\)]/gi, '');
  name = name.replace(/\[\d+(?:\.\d+)+\]/g, '');
  name = name.replace(/\[\d+\]/g, '');
  name = name.replace(/\(\d+(?:\.\d+)+\)/g, '');
  name = name.replace(/\((?:USA|EUR|JPN|Asia|En|Fr|Es|Pt|Pt-BR|World|Unk|v[\d\.]+|Disc\s*\d+|Part\s*\d+)\)/gi, '');
  name = name.replace(/\[(?:Disc\s*\d+|Part\s*\d+)\]/gi, '');

  // Remove trailing disc or underscore/dot part markers (e.g. _disc1, .part02) without breaking titles like "Part 2"
  name = name.replace(/[-_.\s]+(?:disc|disco)[-_.\s]*\d+\s*$/gi, '');
  name = name.replace(/[._](?:part|parte)\d+\s*$/gi, '');

  // Remove words like update, dlc, patch, version, base, backport, fix, etc. (requiring word boundary so words like "Baseball" stay intact)
  name = name.replace(/[-_.\s]+(?:update|atualiza[çc][ãa]o|upd|patch|dlc|add-?on|expansion|base|backport|fix|fpkg|v\d+[\d\.]*)(?=$|[-_.\s\[\(\.]).*$/gi, '');

  // Remove standalone platform tags like " PS5", ".PS4", "_PS5" if other words remain
  const withoutPlatformTag = name.replace(/(?:^|[-_.\s]+)(?:ps5|ps4|ps3|fpkg|exfat|pt[-_]?br)(?=$|[-_.\s]+)/gi, ' ');
  if (withoutPlatformTag.replace(/[-_.\s]/g, '').length > 1) {
    name = withoutPlatformTag;
  }

  // Replace underscores and dots with spaces
  name = name.replace(/[_.]/g, ' ');

  // Clean leftover empty brackets or trailing separators
  name = name.replace(/[\[\(]\s*[\]\)]/g, ' ');
  name = name.replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '');

  // Clean multiple spaces and trim
  name = name.replace(/\s+/g, ' ').trim();

  // Capitalize words nicely (preserving hyphenated words like Spider-Man)
  if (name.length > 0) {
    const words = name.split(' ');
    return words
      .map((word, idx) => {
        const lower = word.toLowerCase();
        if (UPPERCASE_WORDS.has(lower) || /^(?:ppsa|cusa|bles|blus|bces|bcus|npeb|npub)\d{4,5}$/i.test(word)) {
          return word.toUpperCase();
        }
        if (idx > 0 && LOWERCASE_CONNECTORS.has(lower)) return lower;
        if (/^[0-9]+$/.test(word)) return word;
        if (word.includes('-')) {
          return word
            .split('-')
            .map(seg => {
              const segLower = seg.toLowerCase();
              if (UPPERCASE_WORDS.has(segLower)) return segLower.toUpperCase();
              return seg.length > 0 ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : '';
            })
            .join('-');
        }
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(' ');
  }

  return rawName.trim();
}

// Remove firmware / backport / fix / serial tags before extracting a game version
function stripNonVersionNumbers(raw: string): string {
  let cleaned = raw;

  // Remove multi-part archive suffixes (.part1.rar, .zip.001, .r00, .z01)
  cleaned = cleaned.replace(/\.part\d+\.(?:rar|zip|7z)$/i, '');
  cleaned = cleaned.replace(/\.(?:zip|rar|7z)\.\d{3}$/i, '');
  cleaned = cleaned.replace(/\.(?:r\d{2}|z\d{2})$/i, '');

  // Remove bracketed/parenthesized firmware/fix/backport tags: [FW 5.05], (Fix 6.72), [Backport 5.05-9.00], [4.03-4.51]
  cleaned = cleaned.replace(/[\[\(]\s*(?:fw|firmware|fix|backport|bp|jb|jailbreak|ps4|ps5|ps3)\s*[-_:]?\s*[\d.\s/+\-a-z]*[\]\)]/gi, ' ');
  cleaned = cleaned.replace(/[\[\(]\s*\d{1,2}\.\d{2}\s*(?:-|\/|\+|a|ate)\s*\d{1,2}\.\d{2}(?:\s*(?:-|\/|\+)\s*\d{1,2}\.\d{2})*\s*[\]\)]/gi, ' ');

  // Remove inline firmware/fix/backport tags: fix 5.05, backport_6.72, fw 9.00, 5.05-9.00
  cleaned = cleaned.replace(/(?:^|[-_.\s])(?:fw|firmware|fix|backport|bp|jb|jailbreak)[-_\s]*v?\d{1,2}\.\d{2}(?:[-_/+\s]*\d{1,2}\.\d{2})*/gi, ' ');
  cleaned = cleaned.replace(/(?:^|[-_.\s])\d{1,2}\.\d{2}\s*[-/+]\s*\d{1,2}\.\d{2}(?:\s*[-/+]\s*\d{1,2}\.\d{2})*/gi, ' ');

  // Remove PlayStation serials and Switch 16-hex Title IDs
  cleaned = cleaned.replace(/(?:BLES|BLUS|BCES|BCUS|NPEB|NPUB|NPHA|NPHB|MRTC|CUSA|PPSA)[-_]?\d{4,5}/gi, ' ');
  cleaned = cleaned.replace(/\[[0-9a-f]{16}\]/gi, ' ');

  return cleaned;
}

// Normalize major version leading zeros (e.g. "01.09" -> "1.09", "01.002.000" -> "1.002.000")
function normalizeSemanticVersion(ver: string): string {
  const parts = ver.split('.');
  if (parts.length === 0) return ver;
  const major = parseInt(parts[0], 10);
  if (!Number.isNaN(major)) {
    parts[0] = String(major);
  }
  return parts.join('.');
}

// Extract version string (e.g. "v327680 1.1.15.1027", "v65536 1.0.1", "1.2.0", "v327680", "1.35", "1.00")
export function extractVersion(filename: string): string | undefined {
  // 0. Check Sony PlayStation PKG App Version pattern like -A0135-V0100 or -A0100-V0100
  const sonyAppMatch = filename.match(/-A(\d{2})(\d{2})-V\d{4}/i);
  if (sonyAppMatch) {
    const major = parseInt(sonyAppMatch[1], 10);
    const minor = sonyAppMatch[2];
    return `${major}.${minor}`;
  }

  // 1. Check for Nintendo Switch title build version tag like [v327680], (v327680), or [327680]
  let vCode: string | undefined = undefined;
  const switchVMatch = filename.match(/[\[\(](v[0-9]+)[\]\)]/i);
  if (switchVMatch) {
    const code = switchVMatch[1].toLowerCase();
    if (code !== 'v0') {
      vCode = code;
    }
  } else {
    const standaloneVMatch = filename.match(/(?:^|[-_\s])(v[0-9]{4,8})(?:$|[-_\s\.\[\)])/i);
    if (standaloneVMatch) {
      vCode = standaloneVMatch[1].toLowerCase();
    } else {
      // Bracketed integer without 'v' like [327680], [65536], [131072] (5 to 8 digits, not 16-hex Title IDs)
      const bracketNumMatch = filename.match(/\[([0-9]{5,8})\]/);
      if (bracketNumMatch) {
        vCode = `v${bracketNumMatch[1]}`;
      }
    }
  }

  const sanitized = stripNonVersionNumbers(filename);

  // 2. Check for semantic / display version like [1.1.15.1027], [1.2.0], [v01.09], v1.2.0, update 1.2
  let semVer: string | undefined = undefined;

  // 2a. Check inside brackets or parentheses like [1.1.15.1027], [v1.09], (01.002.000)
  const bracketVerMatch = sanitized.match(/[\[\(]\s*(?:v|ver|versao|versão|version)?\s*([0-9]+\.[0-9]+(?:\.[0-9]+)*)\s*[\]\)]/i);
  if (bracketVerMatch) {
    semVer = normalizeSemanticVersion(bracketVerMatch[1]);
  } else {
    // 2b. Check with explicit prefix: v1.2, v01.09, version 1.2, versao 1.05, update 1.2, upd 1.2, patch 1.2
    const explicitVerMatch = sanitized.match(/(?:^|[-_.\s\[\(])(?:v|version|versao|versão|ver|update|upd|atualização|atualizacao|patch)[-_\s]*([0-9]+\.[0-9]+(?:\.[0-9]+)*)/i);
    if (explicitVerMatch) {
      semVer = normalizeSemanticVersion(explicitVerMatch[1]);
    } else {
      // 2c. Generic version pattern in filename like "- 1.2.0" or "_1.09"
      const genericVerMatch = sanitized.match(/(?:[-_\s])v?([0-9]+\.[0-9]+(?:\.[0-9]+)?)(?=$|[-_.\s\]\)])/i);
      if (genericVerMatch) {
        semVer = normalizeSemanticVersion(genericVerMatch[1]);
      } else {
        // 2d. Single integer version after prefix like update 2, upd 3
        const singleIntMatch = sanitized.match(/(?:^|[-_.\s\[\(])(?:version|versao|versão|ver|update|upd|patch)[-_\s]*([0-9]+)(?:$|[-_\s\.\[\)])/i);
        if (singleIntMatch) {
          semVer = singleIntMatch[1];
        }
      }
    }
  }

  // Combine both if present (e.g. "v327680 1.1.15.1027")
  if (vCode && semVer) {
    if (vCode === semVer || `v${semVer}` === vCode) return vCode;
    return `${vCode} ${semVer}`;
  }
  if (vCode) {
    return vCode;
  }
  if (semVer) {
    return semVer;
  }

  return undefined;
}

// Helper to check if a file is a DLC based on path hierarchy or filename tags
export function isDlcFile(filename: string, folderName: string, pathParts?: string[]): boolean {
  const lowerFile = filename.toLowerCase();
  const lowerFolder = folderName.toLowerCase();

  // 1. Any folder in the hierarchy is a dedicated DLC folder
  if (pathParts && pathParts.slice(0, -1).some(part => isDlcFolder(part))) return true;
  if (isDlcFolder(lowerFolder)) return true;

  // 2. Keyword check in filename or folder
  return /(?:dlc|add-?on|expansion|expansao|expansão|bonus|booster|pass|season pass)/i.test(lowerFile) ||
         /(?:dlc|add-?on|expansion|expansao|expansão)/i.test(lowerFolder);
}

// Helper to check if a file explicitly indicates a BASE game ("se tiver base ou v0: é o arquivo base")
export function isExplicitBaseFile(filename: string): boolean {
  const lower = filename.toLowerCase();

  // 1. Tags like [BASE], (BASE), [base], (base)
  if (/\[base\]|\(base\)/i.test(lower)) return true;

  // 2. Word "base" as separate token
  if (/(?:^|[-_\s\.])base(?:[-_\s\.]|$)/i.test(lower)) return true;

  // 3. Tag [v0], (v0) or "v0" token
  if (/\[v0\]|\(v0\)/i.test(lower)) return true;
  if (/(?:^|[-_\s\.])v0(?:[-_\s\.]|$)/i.test(lower)) return true;

  // 4. Switch base title ID (16 hex ending in 000)
  if (/\[[0-9a-f]{13}000\]/i.test(lower)) return true;

  // 5. Sony PKG base version -A0100-V0100
  if (/-a0100-v\d{4}/i.test(lower) && !/(?:update|patch|fix|backport)/i.test(lower)) return true;

  return false;
}

// Helper to check if a file explicitly indicates an UPDATE ("se tiver upd ou update")
export function isExplicitUpdateFile(filename: string, folderName: string, pathParts?: string[]): boolean {
  const lower = filename.toLowerCase();

  // 1. Any folder in the hierarchy is an Update folder
  if (pathParts && pathParts.slice(0, -1).some(part => isUpdateFolder(part))) return true;
  if (isUpdateFolder(folderName)) return true;

  // 2. Explicit bracket/parenthesis tags like [UPD], [UPDATE], [PATCH], [BACKPORT], [FIX]
  if (/\[(?:upd|update|patch|backport|fix(?:\s*[\d.\-]+)?)\]|\((?:upd|update|patch|backport|fix(?:\s*[\d.\-]+)?)\)/i.test(lower)) return true;

  // 3. Word "update", "upd", "patch", "atualização", "atualizacao", "backport" as token or separator
  if (/(?:^|[-_\s\.])(?:update|upd|patch|atualiza[çc][ãa]o|backport)(?:[-_\s\.]|$)/i.test(lower)) return true;

  // 4. Switch build version tag > 0 like [v65536], [v327680]
  const switchBuildMatch = lower.match(/[\[\(]v([0-9]+)[\]\)]/);
  if (switchBuildMatch && parseInt(switchBuildMatch[1], 10) > 0) return true;

  // 5. Standalone bracketed build numbers (e.g. [65536], [131072], [327680] - 5 to 8 digits)
  const bracketNumMatch = lower.match(/\[([0-9]{5,8})\]/);
  if (bracketNumMatch && parseInt(bracketNumMatch[1], 10) >= 65536) return true;

  // 6. Switch update Title ID (16 hex ending in 800)
  if (/\[[0-9a-f]{13}800\]/i.test(lower)) return true;

  // 7. Sony PKG update app version > 0100 (e.g. -A0135-V0100)
  const sonyAppMatch = lower.match(/-a(\d{4})-v\d{4}/);
  if (sonyAppMatch && parseInt(sonyAppMatch[1], 10) > 100) return true;

  return false;
}

// Categorize file into base, update, or dlc
export function categorizeFile(
  filename: string,
  folderName: string,
  fullPathParts?: string[],
  hasBaseAlreadyFound: boolean = false
): { category: FileCategory; version?: string; dlcName?: string } {
  // DLC follows current logic: files with dlc keyword or in dlc subfolders
  if (isDlcFile(filename, folderName, fullPathParts)) {
    return { category: 'dlc', version: extractVersion(filename), dlcName: filename };
  }

  // Multi-part archive or Disc 2+ continuations belong to base, not updates
  if (isContinuationPartFile(filename)) {
    return { category: 'base', version: extractVersion(filename) };
  }

  // If it has base or v0 -> base file
  if (isExplicitBaseFile(filename)) {
    return { category: 'base', version: extractVersion(filename) };
  }

  // If it has upd or update OR has "nada" but base was already found -> update file
  if (isExplicitUpdateFile(filename, folderName, fullPathParts) || hasBaseAlreadyFound) {
    return { category: 'update', version: extractVersion(filename) };
  }

  // Check game extension
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (GAME_EXTENSIONS.has(ext) || isMultiPartArchiveExtension(filename)) {
    return { category: 'base', version: extractVersion(filename) };
  }

  return { category: 'extra' };
}

// Compare semantic version numbers (returns 1 if a > b, -1 if a < b, 0 if equal)
export function compareVersions(v1?: string, v2?: string): number {
  if (!v1 && !v2) return 0;
  if (!v1) return -1;
  if (!v2) return 1;

  // Check if both have Switch build number like v327680
  const vNum1Match = v1.match(/\bv([0-9]{4,8})\b/i);
  const vNum2Match = v2.match(/\bv([0-9]{4,8})\b/i);

  if (vNum1Match && vNum2Match) {
    const n1 = parseInt(vNum1Match[1], 10);
    const n2 = parseInt(vNum2Match[1], 10);
    if (n1 !== n2) {
      return n1 > n2 ? 1 : -1;
    }
  }

  // Extract semantic dot-separated parts
  const sem1Match = v1.match(/([0-9]+(?:\.[0-9]+)+)/);
  const sem2Match = v2.match(/([0-9]+(?:\.[0-9]+)+)/);

  if (sem1Match && sem2Match) {
    const parts1 = sem1Match[1].split('.').map(p => parseInt(p, 10) || 0);
    const parts2 = sem2Match[1].split('.').map(p => parseInt(p, 10) || 0);
    const maxLength = Math.max(parts1.length, parts2.length);
    for (let i = 0; i < maxLength; i++) {
      const num1 = parts1[i] || 0;
      const num2 = parts2[i] || 0;
      if (num1 > num2) return 1;
      if (num1 < num2) return -1;
    }
  }

  return v1.localeCompare(v2);
}

// Detect platform scope from ancestor folder names (e.g. PS5, PS4, Switch)
function detectPlatformFromPathParts(pathParts: string[]): 'PS5' | 'PS4' | 'PS3' | 'Nintendo Switch' | undefined {
  for (let i = pathParts.length - 1; i >= 0; i--) {
    const norm = normalizeToken(pathParts[i]);
    if (/(?:^|\s)(?:ps5|playstation\s*5)(?:\s|$)/i.test(norm)) return 'PS5';
    if (/(?:^|\s)(?:ps4|playstation\s*4)(?:\s|$)/i.test(norm)) return 'PS4';
    if (/(?:^|\s)(?:ps3|playstation\s*3)(?:\s|$)/i.test(norm)) return 'PS3';
    if (/(?:^|\s)(?:switch|nintendo\s*switch|nsw)(?:\s|$)/i.test(norm)) return 'Nintendo Switch';
  }
  return undefined;
}

// Guess platform from folder/extension/serials/format
export function guessPlatform(files: GameFile[], formatType?: GameFormatType, folderPath?: string): string {
  const exts = new Set(files.map(f => f.extension.toLowerCase()));
  const allPaths = files.map(f => f.originalPath);
  const pathParts = folderPath ? folderPath.split('/').filter(Boolean) : [];
  const ancestorPlatform = detectPlatformFromPathParts(pathParts);

  // 1. Nintendo Switch
  if (exts.has('nsp') || exts.has('xci') || exts.has('nsz') || exts.has('xcz')) return 'Nintendo Switch';
  if (files.some(f => /\[0100[0-9a-f]{12}\]/i.test(f.filename))) return 'Nintendo Switch';

  // 2. PS5 strong signals (.exfat, PPSA serial, sce_sys/param.json)
  if (exts.has('exfat')) return 'PS5';
  if (files.some(f => /PPSA[-_]?\d{5}/i.test(f.originalPath))) return 'PS5';
  if (allPaths.some(p => /\/sce_sys\/param\.json$/i.test(p))) return 'PS5';

  // 3. PS4 strong signal (CUSA serial)
  if (files.some(f => /CUSA[-_]?\d{5}/i.test(f.originalPath))) return 'PS4';

  // 4. PS3 strong signal
  if (allPaths.some(p => /\/ps3_game\//i.test(p) || /ps3_disc\.sfb$/i.test(p))) return 'PS3';
  if (files.some(f => /(?:BLES|BLUS|BCES|BCUS|NPEB|NPUB)[-_]?\d{5}/i.test(f.originalPath))) return 'PS3';

  // 5. Explicit platform folder in path (e.g. /PS5/Testados/... or /PS4/Nao Testados/...)
  if (ancestorPlatform) return ancestorPlatform;

  // 6. PS5 folder-format game (has eboot.bin, sce_sys, sce_module, etc.)
  if (formatType === 'folder') return 'PS5';

  // 7. Filename mentions PS5 or PS4 explicitly
  if (files.some(f => /(?:^|[-_.\s\[\(])ps5(?:$|[-_.\s\]\)])/i.test(f.filename))) return 'PS5';
  if (files.some(f => /(?:^|[-_.\s\[\(])ps4(?:$|[-_.\s\]\)])/i.test(f.filename))) return 'PS4';

  // 8. Generic PKG / other consoles
  if (exts.has('pkg')) return 'PlayStation (PS4/PS5)';
  if (exts.has('cia') || exts.has('3ds')) return 'Nintendo 3DS';
  if (exts.has('iso')) return 'Console ISO (PS2/Wii/PSP/Xbox)';
  if (exts.has('exe')) return 'PC Windows';
  if (exts.has('chd') || exts.has('rvz') || exts.has('gcm')) return 'Retro / Emulador';

  return 'Geral';
}

// Check if path or folder is a system/junk folder that should be ignored
export function isSystemOrJunkPath(rawPath: string): boolean {
  const lower = rawPath.toLowerCase();

  // Hidden files or system directories
  if (/\/\.[^\/]+/i.test(rawPath) || lower.includes('$recycle.bin') || lower.includes('system volume information')) {
    return true;
  }

  // Temp GUID / UUID folders like 8866f8a9-70c9-43a2-bfbe-ee00aa2dc417
  if (/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i.test(rawPath)) {
    return true;
  }

  const parts = rawPath.split('/').map(p => p.toLowerCase());
  const filename = parts[parts.length - 1] || '';

  if (filename === 'desktop.ini' || filename === 'thumbs.db' || filename === '.ds_store') {
    return true;
  }

  const junkFolderNames = new Set([
    'screenshots', 'capturas de tela', 'system32', 'recycler'
  ]);

  for (const part of parts) {
    if (junkFolderNames.has(part)) {
      return true;
    }
  }

  return false;
}

// Generic root / platform container folders (not game titles, not meaningful status labels)
const PLATFORM_AND_DRIVE_FOLDERS = new Set([
  'raiz', 'root', 'hd', 'hd externo', 'hdd', 'ssd', 'usb', 'pendrive', 'externo', 'external',
  'drive', 'disco', 'storage', 'armazenamento', 'downloads', 'download', 'arquivos', 'files',
  'media', 'midia', 'imagens', 'roms', 'isos', 'games', 'jogos', 'meus jogos', 'my games',
  'biblioteca', 'library', 'colecao', 'collection',
  'ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psx', 'psp', 'psvita', 'ps vita', 'vita',
  'playstation', 'playstation 1', 'playstation 2', 'playstation 3', 'playstation 4', 'playstation 5',
  'ps4 games', 'ps5 games', 'ps3 games', 'jogos ps4', 'jogos ps5', 'jogos ps3',
  'jogos de ps4', 'jogos de ps5', 'jogos de ps3',
  'switch', 'nintendo switch', 'jogos switch', 'switch games', 'nsw',
  'wii', 'wiiu', 'wii u', 'gamecube', 'ngc', 'n64', 'snes', 'nes',
  '3ds', 'nds', 'gba', 'gbc', 'gb', 'megadrive', 'sega', 'genesis',
  'xbox', 'xbox360', 'xbox 360', 'xboxone', 'xbox one', 'pc'
]);

// Organizational / status / format folders (e.g., Testados, Nao Testados, Funcionando, Compactados)
const ORGANIZATIONAL_FOLDERS = new Set([
  // Test status
  'testados', 'testado', 'tested', 'ja testados', 'testados ok', 'testados e funcionando',
  'nao testados', 'nao testado', 'naotestados', 'untested', 'sem testar', 'sem teste',
  'para testar', 'pra testar', 'a testar', 'em teste', 'testar', 'falta testar',
  'ainda nao testados', 'pendentes', 'pendente', 'pending',
  // Working status
  'funcionando', 'funcionam', 'funciona', 'working', 'ok', 'verificados', 'verificado',
  'aprovados', 'aprovado', 'confirmados', 'prontos', 'pronto', 'ready',
  'nao funcionando', 'nao funcionam', 'nao funciona', 'not working',
  'com defeito', 'defeito', 'com erro', 'erro', 'erros', 'quebrados', 'quebrado',
  'broken', 'corrompidos', 'reprovados', 'problema', 'problemas',
  // Format / Packaging
  'pkg', 'pkgs', 'fpkg', 'fpkgs', 'exfat', 'dumps', 'dump',
  'pasta', 'pastas', 'formato pasta', 'em pasta', 'folder', 'folders',
  'extracted', 'extraidos', 'extraido', 'descompactados', 'descompactado',
  'compactados', 'compactado', 'compressed', 'zip', 'zips', 'rar', 'rars', '7z', 'archives',
  'itemzflow', 'etahen', 'goldhen', 'backport', 'backports', 'fix', 'fixes',
  // Curation / Personal
  'backups', 'backup', 'novos', 'novo', 'new', 'recentes', 'baixados', 'baixar',
  'favoritos', 'favorites', 'zerados', 'jogando', 'instalados', 'para instalar', 'instalar',
  'fila', 'backlog', 'outros', 'diversos', 'variados', 'extras', 'exclusivos',
  'indies', 'indie', 'vr', 'psvr', 'psvr2', 'coop', 'co op', 'multiplayer',
  'dublados', 'legendados', 'pt br', 'ptbr'
]);

const INTERNAL_GAME_SUBFOLDERS = new Set([
  'ps3_game', 'ps3_update', 'ps3_extra', 'usrdir', 'licdir', 'tropdir', 'insdir', 'exdir',
  'content', 'sys-data', 'sce_sys', 'sce_module'
]);

// Subfolders that contain DLCs or Updates within a game's folder
const DLC_SUBFOLDER_NAMES = new Set([
  'dlc', 'dlcs', "dlc's", 'add-on', 'add-ons', 'addons', 'addon', 'expansion', 'expansions',
  'expansao', 'expansão', 'expansoes', 'expansões', 'conteudo extra', 'conteúdo extra',
  'extra content', 'bonus', 'bonus content', 'booster', 'season pass', 'pass',
  'unlocker', 'unlockers', 'soundtrack', 'trilha sonora', 'tema', 'temas', 'theme', 'themes',
  'avatar', 'avatars'
]);

const UPDATE_SUBFOLDER_NAMES = new Set([
  'update', 'updates', 'upd', 'upds', 'patch', 'patches', 'atualizacao', 'atualização',
  'atualizacoes', 'atualizações', 'update files', 'backport', 'backports', 'fix', 'fixes',
  'traducao', 'tradução', 'dublagem', 'legendas', 'idioma', 'idiomas', 'language', 'languages',
  'pt br', 'ptbr'
]);

const BASE_SUBFOLDER_NAMES = new Set([
  'base', 'base game', 'jogo base', 'main', 'principal', 'game', 'jogo', 'pkg', 'pkgs', 'fpkg',
  'disc 1', 'disc 2', 'disc 3', 'disco 1', 'disco 2', 'disco 3', 'cd1', 'cd2',
  'parte 1', 'parte 2', 'part 1', 'part 2'
]);

// Strip optional leading numeric prefix like "01 - Testados" or "2. Nao Testados"
function stripLeadingFolderNumber(norm: string): string {
  return norm.replace(/^\d{1,3}\s*[.)]?\s*/, '').trim();
}

export function isOrganizationalFolderName(folderName: string): boolean {
  const trimmed = folderName.trim();
  const norm = normalizeToken(trimmed);
  if (!norm) return false;
  if (ORGANIZATIONAL_FOLDERS.has(norm)) return true;

  const withoutNum = stripLeadingFolderNumber(norm);
  if (withoutNum && ORGANIZATIONAL_FOLDERS.has(withoutNum)) return true;

  // Patterns like "PS5 Testados", "PS4 Nao Testados", "Jogos Testados"
  if (/^(?:jogos|games|ps4|ps5|ps3|switch)\s+(?:de\s+)?(?:testados|nao testados|funcionando|nao funcionando|pendentes|novos|baixados|compactados|extraidos|exfat|pkg|fpkg|pasta|pastas|zip|rar)/i.test(withoutNum)) {
    return true;
  }

  // Firmware folders like "FW 4.50", "4.03", "9.00", "4.03-4.51", "Desbloqueio 5.05"
  if (/^(?:fw|firmware|desbloqueio|jb|jailbreak)?\s*\d{1,2}\.\d{2}(?:\s*(?:a|ate|-)?\s*\d{1,2}\.\d{2})?$/i.test(withoutNum)) {
    return true;
  }

  // Alphabetical index folders: "A", "B", "A-F", "G-M", "A a M", "0-9" (requires separator for ranges so "F1" or "Fe" won't match)
  if (/^[a-z0-9]$/i.test(trimmed) || /^[a-z0-9](?:\s*-\s*|\s+(?:a|ate|to)\s+)[a-z0-9]$/i.test(trimmed)) {
    return true;
  }

  return false;
}

export function isGenericContainerFolder(folderName: string): boolean {
  const trimmed = folderName.trim();
  if (/^[a-z]:$/i.test(trimmed)) return true; // Drive letter like D:

  const norm = normalizeToken(trimmed);
  if (!norm) return true;
  if (PLATFORM_AND_DRIVE_FOLDERS.has(norm)) return true;
  if (isOrganizationalFolderName(trimmed)) return true;

  const withoutNum = stripLeadingFolderNumber(norm);
  if (withoutNum && PLATFORM_AND_DRIVE_FOLDERS.has(withoutNum)) return true;

  // Storage labels like "HD 2TB", "SSD 1TB", "HD Externo 4TB"
  if (/^(?:hd|hdd|ssd|usb|disco|drive)(?:\s+externo)?\s*\d+\s*(?:gb|tb)$/i.test(withoutNum)) {
    return true;
  }

  return false;
}

export function isInternalGameFolder(folderName: string): boolean {
  return INTERNAL_GAME_SUBFOLDERS.has(folderName.toLowerCase().trim());
}

export function isDlcFolder(folderName: string): boolean {
  const norm = normalizeToken(folderName);
  return DLC_SUBFOLDER_NAMES.has(norm) || DLC_SUBFOLDER_NAMES.has(folderName.toLowerCase().trim());
}

export function isUpdateFolder(folderName: string): boolean {
  const norm = normalizeToken(folderName);
  if (UPDATE_SUBFOLDER_NAMES.has(norm) || UPDATE_SUBFOLDER_NAMES.has(folderName.toLowerCase().trim())) return true;
  // Match subfolders like "Fix 5.05", "Backport 6.72", "Update 1.35", "Patch v2.0"
  return /^(?:fix|backport|update|upd|patch|atualizacao)\s+[\dv.\-]+/i.test(norm);
}

export function isBaseSubfolder(folderName: string): boolean {
  const norm = normalizeToken(folderName);
  return BASE_SUBFOLDER_NAMES.has(norm) || /^(?:disc|disco|cd|parte|part)\s*\d+$/i.test(norm);
}

export function isAuxiliaryGameSubfolder(folderName: string): boolean {
  return isInternalGameFolder(folderName) || isDlcFolder(folderName) || isUpdateFolder(folderName) || isBaseSubfolder(folderName);
}

// Check if a folder name is purely a PlayStation Title ID or generic inner app wrapper (e.g. PPSA01285-app, app)
function isInnerAppWrapperFolder(folderName: string): boolean {
  const norm = normalizeToken(folderName);
  if (['app', 'game', 'base', 'data', 'dump', 'files', 'ps5', 'ps4'].includes(norm)) return true;
  return /^(?:ppsa|cusa|bles|blus|bces|bcus)[-_]?\d{4,5}(?:[-_](?:app|patch|base|data|\d{2}))?$/i.test(folderName.trim());
}

// Find closest meaningful organizational folder label from ancestor folders (e.g. "Testados", "Nao Testados")
function findOrganizationFolder(ancestorParts: string[], heuristicContainerDirs?: Set<string>): string | undefined {
  // Walk from closest parent upwards so nested org folders like PS5/Testados return "Testados"
  for (let i = ancestorParts.length - 1; i >= 0; i--) {
    const part = ancestorParts[i];
    if (isOrganizationalFolderName(part)) {
      return part.trim();
    }
  }
  // Fallback: if a custom non-platform folder was heuristically detected as an org container
  if (heuristicContainerDirs) {
    for (let i = ancestorParts.length - 1; i >= 0; i--) {
      const part = ancestorParts[i];
      const partialPath = ancestorParts.slice(0, i + 1).join('/');
      if (
        heuristicContainerDirs.has(partialPath) &&
        !PLATFORM_AND_DRIVE_FOLDERS.has(normalizeToken(part)) &&
        !/^[a-z]:$/i.test(part.trim()) &&
        i > 0 // skip the root folder selected by user unless it's explicitly an org folder
      ) {
        return part.trim();
      }
    }
  }
  return undefined;
}

// Main Parser Function: takes raw paths / file objects and produces grouped games catalog
export function parseGamePaths(
  inputs: Array<{ path: string; size?: number }>,
  options: ParserOptions = { groupByFolder: true, ignoreNonGameFiles: true, detectVersionsInFilenames: true }
): ScanResult {
  interface RawEntry {
    rawPath: string;
    pathParts: string[];
    dirPath: string;
    filename: string;
    folderName: string;
    ext: string;
    size: number;
  }

  interface DirNode {
    path: string;
    name: string;
    parentPath: string;
    parts: string[];
    depth: number;
    directFiles: RawEntry[];
    directSubdirs: Set<string>;
    hasEboot: boolean;
    hasSceSys: boolean;
    hasSceModule: boolean;
    hasParamJson: boolean;
    hasPs3Game: boolean;
    hasStandaloneGameFile: boolean;
  }

  interface IntermediateFile {
    id: string;
    originalPath: string;
    filename: string;
    extension: string;
    folderName: string;
    pathParts: string[];
    sizeBytes: number;
    fromFolderGame: boolean;
  }

  interface IntermediateGroup {
    id: string;
    title: string;
    rawFolderName?: string;
    folderPath: string;
    rawFiles: IntermediateFile[];
    totalSizeBytes: number;
    isFolderFormat: boolean;
    forcedPlatform?: string;
    organizationFolder?: string;
  }

  // PASS 0: Normalize entries & filter system junk
  const entries: RawEntry[] = [];
  let totalFiles = 0;
  let totalSize = 0;
  let unclassifiedFilesCount = 0;

  for (const input of inputs) {
    const rawPath = input.path.trim().replace(/\\/g, '/');
    if (!rawPath) continue;

    if (isSystemOrJunkPath(rawPath)) {
      unclassifiedFilesCount++;
      continue;
    }

    const size = input.size || 0;
    totalFiles++;
    totalSize += size;

    const pathParts = rawPath.split('/').filter(Boolean);
    const filename = pathParts.length > 0 ? pathParts[pathParts.length - 1] : rawPath;
    const folderName = pathParts.length > 1 ? pathParts[pathParts.length - 2] : 'Raiz';
    const dirPath = pathParts.length > 1 ? pathParts.slice(0, -1).join('/') : '';
    const ext = filename.includes('.') ? filename.split('.').pop()?.toLowerCase() || '' : '';

    entries.push({ rawPath, pathParts, dirPath, filename, folderName, ext, size });
  }

  // PASS 1: Build directory tree & detect folder-format game roots (PS5 dumps, PS3 JB folders)
  const dirMap = new Map<string, DirNode>();

  const ensureDir = (parts: string[]): DirNode => {
    const p = parts.join('/');
    let node = dirMap.get(p);
    if (!node) {
      node = {
        path: p,
        name: parts[parts.length - 1] || '',
        parentPath: parts.length > 1 ? parts.slice(0, -1).join('/') : '',
        parts: [...parts],
        depth: parts.length,
        directFiles: [],
        directSubdirs: new Set(),
        hasEboot: false,
        hasSceSys: false,
        hasSceModule: false,
        hasParamJson: false,
        hasPs3Game: false,
        hasStandaloneGameFile: false,
      };
      dirMap.set(p, node);
      if (parts.length > 1) {
        const parent = ensureDir(parts.slice(0, -1));
        parent.directSubdirs.add(p);
      }
    }
    return node;
  };

  for (const entry of entries) {
    if (entry.pathParts.length <= 1) continue;
    const dirParts = entry.pathParts.slice(0, -1);
    const dir = ensureDir(dirParts);
    dir.directFiles.push(entry);

    const lowerFile = entry.filename.toLowerCase();
    if (lowerFile === 'eboot.bin') dir.hasEboot = true;
    if (lowerFile === 'ps3_disc.sfb') dir.hasPs3Game = true;
    if (lowerFile === 'param.json') {
      dir.hasParamJson = true;
      if (dir.name.toLowerCase() === 'sce_sys' && dir.parentPath) {
        const parent = dirMap.get(dir.parentPath);
        if (parent) parent.hasParamJson = true;
      }
    }

    if (STANDALONE_GAME_EXTENSIONS.has(entry.ext) || isMultiPartArchiveExtension(entry.filename)) {
      dir.hasStandaloneGameFile = true;
    }

    // Mark parent flags for special subfolders
    const lowerDir = dir.name.toLowerCase();
    if (dir.parentPath) {
      const parent = dirMap.get(dir.parentPath);
      if (parent) {
        if (lowerDir === 'sce_sys') parent.hasSceSys = true;
        if (lowerDir === 'sce_module') parent.hasSceModule = true;
        if (lowerDir === 'ps3_game') parent.hasPs3Game = true;
      }
    }
  }

  // Track detected folder-format game roots: dirPath -> platform
  const folderGameRoots = new Map<string, string>();
  const allDirsByDepth = Array.from(dirMap.values()).sort((a, b) => a.depth - b.depth);

  const hasFolderGameAncestor = (dirPath: string): string | undefined => {
    const parts = dirPath.split('/').filter(Boolean);
    for (let i = 1; i <= parts.length; i++) {
      const candidate = parts.slice(0, i).join('/');
      if (folderGameRoots.has(candidate)) return candidate;
    }
    return undefined;
  };

  const hasDlcInParts = (parts: string[]): boolean => parts.some(part => isDlcFolder(part));

  // Pass 1A: Definite folder-format games (eboot.bin, sce_sys, sce_module, PS3_GAME)
  for (const dir of allDirsByDepth) {
    if (hasFolderGameAncestor(dir.path)) continue;
    // Never treat a DLC subfolder (e.g. Game/DLC/MyDLC/sce_sys/param.json) as a standalone game!
    if (hasDlcInParts(dir.parts)) continue;

    if (dir.hasPs3Game) {
      folderGameRoots.set(dir.path, 'PS3');
      continue;
    }

    if (dir.hasEboot || dir.hasSceSys || dir.hasSceModule) {
      let rootPath = dir.path;

      // If this folder is a nested wrapper like "PPSA01285-app" or "app" inside a named game folder, promote up 1 level
      if (isInnerAppWrapperFolder(dir.name) && dir.parentPath) {
        const parent = dirMap.get(dir.parentPath);
        if (
          parent &&
          parent.depth > 1 &&
          !isGenericContainerFolder(parent.name) &&
          !hasFolderGameAncestor(parent.path)
        ) {
          // Only promote if parent doesn't hold multiple unrelated games
          const nonAuxSubdirs = Array.from(parent.directSubdirs).filter(sub => {
            const subNode = dirMap.get(sub);
            return subNode && !isAuxiliaryGameSubfolder(subNode.name);
          });
          if (nonAuxSubdirs.length <= 1 && !parent.hasStandaloneGameFile) {
            rootPath = parent.path;
          }
        }
      }

      // Skip if root is a generic container folder (e.g. eboot.bin accidentally dropped directly in PS5/)
      const rootNode = dirMap.get(rootPath);
      if (rootNode && !isGenericContainerFolder(rootNode.name)) {
        const ancestorPlatform = detectPlatformFromPathParts(rootNode.parts);
        const platform = dir.hasParamJson ? 'PS5' : (ancestorPlatform === 'PS4' ? 'PS4' : 'PS5');
        folderGameRoots.set(rootPath, platform);
      }
    }
  }

  // Helper to inspect subtree stats for fallback PS5 folder-format games (folders without eboot.bin/sce_sys)
  const subtreeStats = new Map<string, { fileCount: number; hasStandalone: boolean; hasFolderGame: boolean; hasPs5DataFile: boolean; hasStrongEngineFile: boolean }>();

  for (const dir of [...allDirsByDepth].reverse()) {
    let fileCount = dir.directFiles.length;
    let hasStandalone = dir.hasStandaloneGameFile;
    let hasFolderGame = folderGameRoots.has(dir.path);
    let hasPs5DataFile = dir.directFiles.some(f => PS5_FOLDER_DATA_EXTENSIONS.has(f.ext) || f.ext === '');
    let hasStrongEngineFile = dir.directFiles.some(f => STRONG_ENGINE_EXTENSIONS.has(f.ext));

    for (const subPath of dir.directSubdirs) {
      const subStats = subtreeStats.get(subPath);
      if (subStats) {
        fileCount += subStats.fileCount;
        if (subStats.hasStandalone) hasStandalone = true;
        if (subStats.hasFolderGame) hasFolderGame = true;
        if (subStats.hasPs5DataFile) hasPs5DataFile = true;
        if (subStats.hasStrongEngineFile) hasStrongEngineFile = true;
      }
    }

    subtreeStats.set(dir.path, { fileCount, hasStandalone, hasFolderGame, hasPs5DataFile, hasStrongEngineFile });
  }

  // Pass 1B: Fallback PS5 folder-format games (multiple internal data files under a PS5 or org folder without eboot.bin/sce_sys)
  for (const dir of allDirsByDepth) {
    if (dir.depth <= 1) continue;
    if (hasFolderGameAncestor(dir.path)) continue;
    if (hasDlcInParts(dir.parts)) continue;
    if (isGenericContainerFolder(dir.name) || isAuxiliaryGameSubfolder(dir.name)) continue;

    const stats = subtreeStats.get(dir.path);
    if (!stats || stats.hasFolderGame || stats.hasStandalone) continue;

    const parent = dir.parentPath ? dirMap.get(dir.parentPath) : undefined;
    const parentIsContainer = !parent || parent.depth === 1 || isGenericContainerFolder(parent.name);
    if (!parentIsContainer) continue;

    const inPs5Context = detectPlatformFromPathParts(dir.parts.slice(0, -1)) === 'PS5';
    const looksLikePs5FolderGame =
      (inPs5Context && stats.fileCount >= 2 && stats.hasPs5DataFile) ||
      (stats.fileCount >= 2 && stats.hasStrongEngineFile);

    if (looksLikePs5FolderGame) {
      folderGameRoots.set(dir.path, 'PS5');
    }
  }

  // PASS 2: Identify container/organizational folders (explicit + heuristic)
  const containerDirs = new Set<string>();
  const heuristicContainerDirs = new Set<string>();

  for (const dir of allDirsByDepth) {
    if (hasFolderGameAncestor(dir.path)) continue;

    // 2a. Explicit generic / platform / organizational folder
    if (isGenericContainerFolder(dir.name)) {
      containerDirs.add(dir.path);
      continue;
    }

    // 2b. Ancestor of any detected folder-format game
    const stats = subtreeStats.get(dir.path);
    if (stats?.hasFolderGame) {
      containerDirs.add(dir.path);
      heuristicContainerDirs.add(dir.path);
      continue;
    }

    // 2c. Contains non-auxiliary child subdirectories that hold games
    // Note: If this folder directly has its own standalone game files (e.g. a PS4 game folder with base.pkg + a custom DLC subfolder),
    // only treat it as a container if it has 2+ separate non-auxiliary game subfolders.
    let gameChildSubdirCount = 0;
    for (const subPath of dir.directSubdirs) {
      const subNode = dirMap.get(subPath);
      const subStats = subtreeStats.get(subPath);
      if (subNode && !isAuxiliaryGameSubfolder(subNode.name) && subStats && (subStats.hasStandalone || subStats.hasFolderGame)) {
        gameChildSubdirCount++;
      }
    }
    if ((!dir.hasStandaloneGameFile && gameChildSubdirCount >= 1) || gameChildSubdirCount >= 2) {
      containerDirs.add(dir.path);
      heuristicContainerDirs.add(dir.path);
      continue;
    }
  }

  // PASS 3: Group all entries into IntermediateGroups
  const intermediateGroups = new Map<string, IntermediateGroup>();

  for (const entry of entries) {
    const folderRoot = entry.dirPath ? hasFolderGameAncestor(entry.dirPath) : undefined;

    if (folderRoot) {
      // File belongs to a detected PS5 / PS3 folder-format game!
      const rootParts = folderRoot.split('/').filter(Boolean);
      const rootFolderName = rootParts[rootParts.length - 1] || folderRoot;
      const groupTitle = cleanGameTitle(rootFolderName);
      const forcedPlatform = folderGameRoots.get(folderRoot);
      const ancestorPlatform = detectPlatformFromPathParts(rootParts.slice(0, -1));
      const platformScope = (forcedPlatform || ancestorPlatform || 'default').toLowerCase();
      const groupKey = `${platformScope}::${groupTitle.toLowerCase()}`;
      const orgFolder = findOrganizationFolder(rootParts.slice(0, -1), heuristicContainerDirs);

      if (!intermediateGroups.has(groupKey)) {
        intermediateGroups.set(groupKey, {
          id: Math.random().toString(36).substring(2, 9),
          title: groupTitle,
          rawFolderName: rootFolderName,
          folderPath: folderRoot,
          rawFiles: [],
          totalSizeBytes: 0,
          isFolderFormat: true,
          forcedPlatform,
          organizationFolder: orgFolder,
        });
      }

      const group = intermediateGroups.get(groupKey)!;
      group.isFolderFormat = true;
      if (!group.rawFolderName) group.rawFolderName = rootFolderName;
      if (forcedPlatform && !group.forcedPlatform) group.forcedPlatform = forcedPlatform;
      if (orgFolder && !group.organizationFolder) group.organizationFolder = orgFolder;
      group.totalSizeBytes += entry.size;
      group.rawFiles.push({
        id: Math.random().toString(36).substring(2, 9),
        originalPath: entry.rawPath,
        filename: entry.filename,
        extension: entry.ext,
        folderName: entry.folderName,
        pathParts: entry.pathParts,
        sizeBytes: entry.size,
        fromFolderGame: true,
      });
      continue;
    }

    // Check if file resides inside a dedicated DLC folder (supports folder-format DLCs with .json/.pak/.dat/etc.)
    const firstDlcIdx = entry.pathParts.slice(0, -1).findIndex(part => isDlcFolder(part));
    const isInDlcHierarchy = firstDlcIdx >= 0;

    // Standalone file (not inside a folder-format game)
    const isAllowedExt =
      isInDlcHierarchy ||
      !entry.ext ||
      GAME_EXTENSIONS.has(entry.ext) ||
      isMultiPartArchiveExtension(entry.filename) ||
      ['nfo', 'txt'].includes(entry.ext);

    if (options.ignoreNonGameFiles && !isAllowedExt) {
      unclassifiedFilesCount++;
      continue;
    }

    const intermediateFile: IntermediateFile = {
      id: Math.random().toString(36).substring(2, 9),
      originalPath: entry.rawPath,
      filename: entry.filename,
      extension: entry.ext,
      folderName: entry.folderName,
      pathParts: entry.pathParts,
      sizeBytes: entry.size,
      fromFolderGame: false,
    };

    let groupTitle = '';
    let groupRawFolderName: string | undefined = undefined;
    let groupFolderPath = entry.dirPath;
    let orgFolder: string | undefined = undefined;

    if (options.groupByFolder) {
      // If inside a DLC folder (e.g. Game/DLC/Valhalla/data.bin), jump above the DLC folder first
      // so DLC subfolders never become separate games!
      const searchStartIdx = isInDlcHierarchy ? firstDlcIdx - 1 : entry.pathParts.length - 2;

      // Find first non-auxiliary parent folder going upwards
      let candidateIdx = -1;
      for (let i = searchStartIdx; i >= 0; i--) {
        if (!isAuxiliaryGameSubfolder(entry.pathParts[i])) {
          candidateIdx = i;
          break;
        }
      }

      // If the candidate folder's own parent is ALSO a game folder (not a container/root) that directly contains game files
      // (e.g. PS4/Mortal Kombat 11/MK11.pkg + PS4/Mortal Kombat 11/Personagens/Shao_Kahn.pkg), promote to that parent game folder!
      while (candidateIdx > 1) {
        const parentPath = entry.pathParts.slice(0, candidateIdx).join('/');
        const parentName = entry.pathParts[candidateIdx - 1];
        const parentNode = dirMap.get(parentPath);
        if (
          parentNode &&
          parentNode.hasStandaloneGameFile &&
          !containerDirs.has(parentPath) &&
          !isGenericContainerFolder(parentName) &&
          !isAuxiliaryGameSubfolder(parentName)
        ) {
          candidateIdx--;
        } else {
          break;
        }
      }

      const candidateFolder = candidateIdx >= 0 ? entry.pathParts[candidateIdx] : '';
      const candidatePath = candidateIdx >= 0 ? entry.pathParts.slice(0, candidateIdx + 1).join('/') : '';
      const isDirectInRoot = entry.pathParts.length <= 2;
      const isContainer = !candidateFolder || containerDirs.has(candidatePath) || isGenericContainerFolder(candidateFolder);

      if (!isDirectInRoot && !isContainer && candidateFolder !== 'Raiz' && candidateFolder.length > 1) {
        groupTitle = cleanGameTitle(candidateFolder);
        groupRawFolderName = candidateFolder;
        groupFolderPath = candidatePath;
        orgFolder = findOrganizationFolder(entry.pathParts.slice(0, candidateIdx), heuristicContainerDirs);
      } else {
        // Loose game file directly inside root or organizational folder (e.g., PS4/Testados/Bloodborne.pkg)
        groupTitle = cleanGameTitle(entry.filename);
        groupFolderPath = entry.dirPath;
        orgFolder = findOrganizationFolder(entry.pathParts.slice(0, -1), heuristicContainerDirs);
      }
    } else {
      groupTitle = cleanGameTitle(entry.filename);
      orgFolder = findOrganizationFolder(entry.pathParts.slice(0, -1), heuristicContainerDirs);
    }

    const ancestorPlatform = detectPlatformFromPathParts(entry.pathParts.slice(0, -1));
    const platformScope = (ancestorPlatform || 'default').toLowerCase();
    const groupKey = `${platformScope}::${groupTitle.toLowerCase()}`;

    if (!intermediateGroups.has(groupKey)) {
      intermediateGroups.set(groupKey, {
        id: Math.random().toString(36).substring(2, 9),
        title: groupTitle,
        rawFolderName: groupRawFolderName,
        folderPath: groupFolderPath,
        rawFiles: [],
        totalSizeBytes: 0,
        isFolderFormat: false,
        organizationFolder: orgFolder,
      });
    }

    const group = intermediateGroups.get(groupKey)!;
    if (groupRawFolderName && !group.rawFolderName) group.rawFolderName = groupRawFolderName;
    if (orgFolder && !group.organizationFolder) group.organizationFolder = orgFolder;
    group.totalSizeBytes += entry.size;
    group.rawFiles.push(intermediateFile);
  }

  // PASS 4: Categorize files per game group
  const gamesList: GameGroup[] = [];

  for (const group of intermediateGroups.values()) {
    const baseFiles: GameFile[] = [];
    const updateFiles: GameFile[] = [];
    const dlcFiles: GameFile[] = [];
    const extraFiles: GameFile[] = [];

    if (group.isFolderFormat) {
      // Folder-format game (PS5 dump / PS3 JB folder)
      // Separate dedicated DLC and Update subfolders cleanly from base game files
      const folderGameFiles = group.rawFiles.filter(f => f.fromFolderGame);
      const siblingLooseFiles = group.rawFiles.filter(f => !f.fromFolderGame);

      for (const file of folderGameFiles) {
        if (isDlcFile(file.filename, file.folderName, file.pathParts)) {
          dlcFiles.push({
            id: file.id,
            originalPath: file.originalPath,
            filename: file.filename,
            extension: file.extension,
            folderName: file.folderName,
            category: 'dlc',
            version: extractVersion(file.filename),
            dlcName: file.filename,
            sizeBytes: file.sizeBytes,
          });
        } else if (file.pathParts.slice(0, -1).some(part => isUpdateFolder(part))) {
          updateFiles.push({
            id: file.id,
            originalPath: file.originalPath,
            filename: file.filename,
            extension: file.extension,
            folderName: file.folderName,
            category: 'update',
            version: extractVersion(file.filename),
            sizeBytes: file.sizeBytes,
          });
        } else {
          baseFiles.push({
            id: file.id,
            originalPath: file.originalPath,
            filename: file.filename,
            extension: file.extension,
            folderName: file.folderName,
            category: 'base',
            version: extractVersion(file.filename),
            sizeBytes: file.sizeBytes,
          });
        }
      }

      // If any sibling Update/DLC package was merged into the same game group, categorize it cleanly
      for (const file of siblingLooseFiles) {
        const res = categorizeFile(file.filename, file.folderName, file.pathParts, true);
        const gf: GameFile = {
          id: file.id,
          originalPath: file.originalPath,
          filename: file.filename,
          extension: file.extension,
          folderName: file.folderName,
          category: res.category,
          version: res.version,
          dlcName: res.dlcName,
          sizeBytes: file.sizeBytes,
        };
        if (res.category === 'dlc') dlcFiles.push(gf);
        else if (res.category === 'update') updateFiles.push(gf);
        else if (res.category === 'base') baseFiles.push(gf);
        else extraFiles.push(gf);
      }
    } else {
      // Separate extra / non-game files (keeping all files inside DLC folders so folder-format DLCs are never lost)
      const candidateFiles: IntermediateFile[] = [];
      for (const file of group.rawFiles) {
        const ext = file.extension.toLowerCase();
        const inDlcDir = file.pathParts.slice(0, -1).some(part => isDlcFolder(part));
        const isGameExt = inDlcDir || GAME_EXTENSIONS.has(ext) || isMultiPartArchiveExtension(file.filename) || !ext;
        if (!isGameExt && options.ignoreNonGameFiles) {
          extraFiles.push({
            id: file.id,
            originalPath: file.originalPath,
            filename: file.filename,
            extension: file.extension,
            folderName: file.folderName,
            category: 'extra',
            sizeBytes: file.sizeBytes,
          });
        } else {
          candidateFiles.push(file);
        }
      }

      // 1. DLC: files with dlc keyword or inside DLC subfolders
      const dlcCandidates: IntermediateFile[] = [];
      const nonDlcCandidates: IntermediateFile[] = [];

      for (const file of candidateFiles) {
        if (isDlcFile(file.filename, file.folderName, file.pathParts)) {
          dlcCandidates.push(file);
        } else {
          nonDlcCandidates.push(file);
        }
      }

      for (const file of dlcCandidates) {
        dlcFiles.push({
          id: file.id,
          originalPath: file.originalPath,
          filename: file.filename,
          extension: file.extension,
          folderName: file.folderName,
          category: 'dlc',
          version: extractVersion(file.filename),
          dlcName: file.filename,
          sizeBytes: file.sizeBytes,
        });
      }

      // 2. Base and Update Resolution:
      // - If explicit base / v0 / continuation part (part2.rar, Disc 2) -> base
      // - If explicit update (upd, update, patch, backport, [v65536], -A0135-) -> update
      // - If "nada" and base already found -> update
      const explicitBaseCandidates = nonDlcCandidates.filter(
        f => isExplicitBaseFile(f.filename) || isContinuationPartFile(f.filename)
      );
      const explicitUpdateCandidates = nonDlcCandidates.filter(
        f => !isExplicitBaseFile(f.filename) && !isContinuationPartFile(f.filename) && isExplicitUpdateFile(f.filename, f.folderName, f.pathParts)
      );
      const nadaCandidates = nonDlcCandidates.filter(
        f =>
          !isExplicitBaseFile(f.filename) &&
          !isContinuationPartFile(f.filename) &&
          !isExplicitUpdateFile(f.filename, f.folderName, f.pathParts)
      );

      const finalBaseCandidates: IntermediateFile[] = [];
      const finalUpdateCandidates: IntermediateFile[] = [...explicitUpdateCandidates];

      if (explicitBaseCandidates.length > 0) {
        finalBaseCandidates.push(...explicitBaseCandidates);
        // Keep part1.rar as base if part2.rar was in explicitBaseCandidates
        const hasContinuation = explicitBaseCandidates.some(f => isContinuationPartFile(f.filename));
        if (hasContinuation && nadaCandidates.length > 0) {
          finalBaseCandidates.push(nadaCandidates[0]);
          finalUpdateCandidates.push(...nadaCandidates.slice(1));
        } else {
          finalUpdateCandidates.push(...nadaCandidates);
        }
      } else if (nadaCandidates.length > 0) {
        finalBaseCandidates.push(nadaCandidates[0]);
        finalUpdateCandidates.push(...nadaCandidates.slice(1));
      }

      for (const file of finalBaseCandidates) {
        baseFiles.push({
          id: file.id,
          originalPath: file.originalPath,
          filename: file.filename,
          extension: file.extension,
          folderName: file.folderName,
          category: 'base',
          version: extractVersion(file.filename),
          sizeBytes: file.sizeBytes,
        });
      }

      for (const file of finalUpdateCandidates) {
        updateFiles.push({
          id: file.id,
          originalPath: file.originalPath,
          filename: file.filename,
          extension: file.extension,
          folderName: file.folderName,
          category: 'update',
          version: extractVersion(file.filename),
          sizeBytes: file.sizeBytes,
        });
      }
    }

    // Only include groups that have at least one valid game, update or dlc file
    const hasGameContent = baseFiles.length > 0 || updateFiles.length > 0 || dlcFiles.length > 0;
    if (!hasGameContent) {
      continue;
    }

    const activeFiles = [...baseFiles, ...updateFiles, ...dlcFiles];

    // Determine Format Type (prefer base/update files over DLC files so a .pkg DLC doesn't override a folder/.exfat game)
    const primaryFiles = [...baseFiles, ...updateFiles];
    const formatCheckFiles = primaryFiles.length > 0 ? primaryFiles : activeFiles;
    let formatType: GameFormatType = 'other';
    if (group.isFolderFormat) {
      formatType = 'folder';
    } else if (formatCheckFiles.some(f => ['nsp', 'xci', 'nsz', 'xcz'].includes(f.extension.toLowerCase()))) {
      formatType = 'switch';
    } else if (formatCheckFiles.some(f => f.extension.toLowerCase() === 'exfat')) {
      formatType = 'exfat';
    } else if (formatCheckFiles.some(f => f.extension.toLowerCase() === 'pkg')) {
      formatType = 'pkg';
    } else if (formatCheckFiles.some(f => ['zip', 'rar', '7z'].includes(f.extension.toLowerCase()) || isMultiPartArchiveExtension(f.filename))) {
      formatType = 'archive';
    }

    const platformGuess = group.forcedPlatform || guessPlatform(activeFiles, formatType, group.folderPath);
    const isPlayStation = isPlayStationPlatform(platformGuess);

    // Determine latest version:
    // - Switch: strictly from update files
    // - PlayStation (PS5/PS4/PS3): from update files, base files (.pkg/.exfat/archive), and raw game folder name
    let maxVer: string | undefined = undefined;
    const considerVersion = (ver?: string) => {
      if (!ver) return;
      if (!maxVer || compareVersions(ver, maxVer) > 0) {
        maxVer = ver;
      }
    };

    for (const updateFile of updateFiles) {
      considerVersion(updateFile.version);
    }

    if (isPlayStation) {
      for (const baseFile of baseFiles) {
        considerVersion(baseFile.version);
      }
      if (group.rawFolderName) {
        considerVersion(extractVersion(group.rawFolderName));
      }
    }

    const dlcCount = countLogicalDlcs(dlcFiles);

    gamesList.push({
      id: group.id,
      title: group.title,
      folderPath: group.folderPath,
      baseFiles,
      updateFiles,
      dlcFiles,
      dlcCount,
      extraFiles,
      totalSizeBytes: group.totalSizeBytes,
      hasBaseGame: baseFiles.length > 0,
      latestVersion: maxVer,
      platformGuess,
      formatType,
      organizationFolder: group.organizationFolder,
    });
  }

  // Sort games alphabetically by default
  gamesList.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

  return {
    games: gamesList,
    totalFiles,
    totalSize,
    unclassifiedFilesCount,
    rawPathsProcessed: inputs.length,
    scanDate: new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

// Check if platform string corresponds to PS5, PS4 or PS3
export function isPlayStationPlatform(platform?: string): boolean {
  return (
    platform === 'PS5' ||
    platform === 'PS4' ||
    platform === 'PS3' ||
    platform === 'PlayStation (PS4/PS5)'
  );
}

// Normalize multi-part archive filename so .part1.rar + .part2.rar count as 1 unit
function normalizeDlcFileKey(pathStr: string): string {
  return pathStr
    .toLowerCase()
    .replace(/\.part\d+\.(?:rar|zip|7z)$/i, '')
    .replace(/\.(?:zip|rar|7z)\.\d{3}$/i, '')
    .replace(/\.(?:r\d{2}|z\d{2})$/i, '');
}

// Count logical DLC units:
// - Folder-format DLC (a direct subfolder inside DLC/ containing raw files like .bin/.pak/.json/.sfo) counts as 1 DLC
// - Standalone DLC package/archive (.pkg, .nsp, .zip, .rar, etc.) counts as 1 DLC (deduplicating multi-part archives)
export function countLogicalDlcs(dlcFiles: GameFile[]): number {
  if (dlcFiles.length === 0) return 0;

  const standaloneUnitKeys = new Set<string>();
  const subfolderBuckets = new Map<string, { hasPackageFile: boolean; packageKeys: Set<string> }>();

  for (const file of dlcFiles) {
    const normalizedPath = file.originalPath.replace(/\\/g, '/');
    const pathParts = normalizedPath.split('/').filter(Boolean);
    const dirParts = pathParts.slice(0, -1);
    const firstDlcIdx = dirParts.findIndex(part => isDlcFolder(part));
    const ext = file.extension.toLowerCase();
    const isStandalonePkgOrArchive =
      STANDALONE_GAME_EXTENSIONS.has(ext) || isMultiPartArchiveExtension(file.filename);

    if (firstDlcIdx >= 0 && firstDlcIdx + 1 < pathParts.length - 1) {
      // File is inside a subfolder of DLC/ (e.g. Game/DLC/Valhalla/...)
      const subfolderKey = pathParts.slice(0, firstDlcIdx + 2).join('/').toLowerCase();
      let bucket = subfolderBuckets.get(subfolderKey);
      if (!bucket) {
        bucket = { hasPackageFile: false, packageKeys: new Set() };
        subfolderBuckets.set(subfolderKey, bucket);
      }
      if (isStandalonePkgOrArchive) {
        bucket.hasPackageFile = true;
        bucket.packageKeys.add(normalizeDlcFileKey(normalizedPath));
      }
    } else {
      // Direct file inside DLC/ or loose DLC file in the game folder
      standaloneUnitKeys.add(normalizeDlcFileKey(normalizedPath));
    }
  }

  let total = standaloneUnitKeys.size;
  for (const bucket of subfolderBuckets.values()) {
    if (bucket.hasPackageFile) {
      // Subfolder holds package/archive DLCs (e.g. 1 .pkg inside DLC/Valhalla/ or multiple .pkgs inside DLC/Pack/)
      total += bucket.packageKeys.size;
    } else {
      // Folder-format DLC (multiple internal raw files) counts as 1 DLC
      total += 1;
    }
  }

  return total;
}

// Check if a game group belongs to Nintendo Switch format (.nsp, .xci, etc.)
export function isSwitchGame(game: GameGroup): boolean {
  const switchExts = new Set(['nsp', 'xci', 'nsz', 'xcz']);
  const allFiles = [...game.baseFiles, ...game.updateFiles, ...game.dlcFiles, ...game.extraFiles];
  return (
    allFiles.some(f => {
      const ext = f.extension.toLowerCase();
      if (switchExts.has(ext)) return true;
      const pathLower = f.originalPath.toLowerCase();
      return (
        pathLower.includes('.nsp') ||
        pathLower.includes('.xci') ||
        pathLower.includes('.nsz') ||
        pathLower.includes('.xcz') ||
        /\[0100[0-9a-f]{12}\]/i.test(f.filename) ||
        /\[v[0-9]+\]/i.test(f.filename)
      );
    }) || game.platformGuess === 'Nintendo Switch'
  );
}

// Human-readable format label for optional display
export function getGameFormatLabel(game: GameGroup): string {
  switch (game.formatType) {
    case 'folder':
      return 'pasta';
    case 'exfat':
      return '.exfat';
    case 'pkg':
      return '.pkg';
    case 'archive': {
      const allFiles = [...game.baseFiles, ...game.updateFiles, ...game.dlcFiles];
      if (allFiles.some(f => f.extension.toLowerCase() === 'rar' || /\.r\d{2}$/i.test(f.filename))) return '.rar';
      if (allFiles.some(f => f.extension.toLowerCase() === 'zip' || /\.z\d{2}$/i.test(f.filename))) return '.zip';
      if (allFiles.some(f => f.extension.toLowerCase() === '7z')) return '.7z';
      return 'compactado';
    }
    case 'switch':
      return 'switch';
    default:
      return '';
  }
}

export interface FormatListOptions {
  groupByOrgFolder?: boolean;
  showFormat?: boolean;
}

function formatSingleGameLine(game: GameGroup, showFormat: boolean = false): string {
  const titleLower = game.title.toLowerCase();
  const dlcCount = typeof game.dlcCount === 'number' ? game.dlcCount : game.dlcFiles.length;
  const dlcText = dlcCount === 1 ? '1 dlc' : `${dlcCount} dlcs`;

  // Switch games (.nsp, .xci): include update and DLC info
  if (isSwitchGame(game)) {
    let updateText = 'sem updates';
    if (game.latestVersion) {
      updateText = `ultimo update ${game.latestVersion}`;
    } else if (game.updateFiles.length > 0) {
      updateText = 'ultimo update';
    }

    return `${titleLower} (${updateText} e ${dlcText})`;
  }

  // PlayStation games (PS5, PS4, PS3): include game version and DLC count
  if (isPlayStationPlatform(game.platformGuess)) {
    const versionText = game.latestVersion ? `versao ${game.latestVersion}` : 'sem versao';
    const baseLine = `${titleLower} (${versionText} e ${dlcText})`;

    if (showFormat) {
      const label = getGameFormatLabel(game);
      if (label) return `${baseLine} [${label}]`;
    }

    return baseLine;
  }

  // Other consoles/formats: clean game name (with optional format tag if toggled)
  if (showFormat) {
    const label = getGameFormatLabel(game);
    if (label) return `${titleLower} [${label}]`;
  }

  return titleLower;
}

// Generate the simple text list:
// - Switch games (.nsp, .xci): mario (ultimo update 1.2 e 1 dlc)
// - PS5 / PS4 / PS3 games: god of war ragnarok (versao 5.01 e 1 dlc)
// - Other games: game name
export function generateSimpleFormattedList(
  games: GameGroup[],
  options: FormatListOptions = {}
): string {
  if (games.length === 0) {
    return 'Nenhum jogo encontrado no relatório.';
  }

  const { groupByOrgFolder = false, showFormat = false } = options;

  if (!groupByOrgFolder) {
    return games.map(game => formatSingleGameLine(game, showFormat)).join('\n');
  }

  // Group by organizational folder (e.g. Testados, Nao Testados, Geral)
  const grouped = new Map<string, GameGroup[]>();
  for (const game of games) {
    const key = game.organizationFolder || 'Geral';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(game);
  }

  const sortedKeys = Array.from(grouped.keys()).sort((a, b) => {
    if (a === 'Geral') return 1;
    if (b === 'Geral') return -1;
    return a.localeCompare(b, 'pt-BR');
  });

  return sortedKeys
    .map(folder => {
      const items = grouped.get(folder)!;
      const lines = items.map(game => formatSingleGameLine(game, showFormat)).join('\n');
      return `[${folder}]\n${lines}`;
    })
    .join('\n\n');
}
