export const LANGUAGES: [id: string, label: string][] = [
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["json", "JSON"],
  ["xml", "HTML / XML"],
  ["css", "CSS"],
  ["scss", "SCSS"],
  ["php", "PHP"],
  ["python", "Python"],
  ["sql", "SQL"],
  ["bash", "Bash"],
  ["yaml", "YAML"],
  ["ini", "INI / TOML"],
  ["markdown", "Markdown"],
  ["java", "Java"],
  ["kotlin", "Kotlin"],
  ["swift", "Swift"],
  ["csharp", "C#"],
  ["cpp", "C++"],
  ["c", "C"],
  ["go", "Go"],
  ["rust", "Rust"],
  ["ruby", "Ruby"],
  ["diff", "Diff"],
  ["plaintext", "Plain text"],
];

const labels = new Map(LANGUAGES);

export const languageLabel = (id?: string | null) => (id ? (labels.get(id) ?? id) : "Code");
