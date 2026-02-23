import { ActionPanel, Action, Icon, List, LocalStorage, getPreferenceValues, showToast, Toast } from "@raycast/api";
import { useState, useEffect, useRef, useCallback } from "react";
import { execFile } from "child_process";
import { promisify } from "util";
import { readdir } from "fs/promises";
import { join } from "path";

const execFileAsync = promisify(execFile);

interface Preferences {
  projectsPath: string;
  commitCount: string;
}

interface Commit {
  shortSha: string;
  fullSha: string;
  message: string;
  initials: string;
  date: Date;
}

interface Project {
  name: string;
  path: string;
}

const STORAGE_KEYS = {
  relativeTime: "useRelativeTime",
  selectedProject: "selectedProject",
  showSha: "showSha",
  showInitials: "showInitials",
  showDate: "showDate",
} as const;

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
}

function formatRelative(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

async function discoverProjects(basePath: string): Promise<Project[]> {
  const entries = await readdir(basePath, { withFileTypes: true });

  const checks = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map(async (entry) => {
      const fullPath = join(basePath, entry.name);
      try {
        await execFileAsync("git", ["-C", fullPath, "rev-parse", "--git-dir"]);
        return { name: entry.name, path: fullPath } as Project;
      } catch {
        return null;
      }
    });

  const results = await Promise.all(checks);
  return results.filter((p): p is Project => p !== null).sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchCommits(repoPath: string, count: number): Promise<Commit[]> {
  const { stdout } = await execFileAsync("git", [
    "-C",
    repoPath,
    "log",
    "--pretty=format:%h%x00%H%x00%s%x00%an%x00%aI",
    "-n",
    String(count),
  ]);

  if (!stdout.trim()) return [];

  return stdout.split("\n").map((line) => {
    const [shortSha, fullSha, message, author, iso] = line.split("\0");
    return {
      shortSha,
      fullSha,
      message,
      initials: getInitials(author),
      date: new Date(iso),
    };
  });
}

export default function Command() {
  const { projectsPath, commitCount } = getPreferenceValues<Preferences>();
  const count = parseInt(commitCount, 10) || 200;

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [commits, setCommits] = useState<Commit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [filteredText, setFilteredText] = useState("");
  const [relativeTime, setRelativeTime] = useState(false);
  const [showSha, setShowSha] = useState(true);
  const [showInitials, setShowInitials] = useState(true);
  const [showDate, setShowDate] = useState(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Load saved display preferences
  useEffect(() => {
    Promise.all([
      LocalStorage.getItem<boolean>(STORAGE_KEYS.relativeTime),
      LocalStorage.getItem<boolean>(STORAGE_KEYS.showSha),
      LocalStorage.getItem<boolean>(STORAGE_KEYS.showInitials),
      LocalStorage.getItem<boolean>(STORAGE_KEYS.showDate),
    ]).then(([rt, sha, initials, date]) => {
      if (rt !== undefined) setRelativeTime(rt);
      if (sha !== undefined) setShowSha(sha);
      if (initials !== undefined) setShowInitials(initials);
      if (date !== undefined) setShowDate(date);
    });
  }, []);

  // Discover projects and restore last selection
  useEffect(() => {
    (async () => {
      try {
        const [found, savedName] = await Promise.all([
          discoverProjects(projectsPath),
          LocalStorage.getItem<string>(STORAGE_KEYS.selectedProject),
        ]);
        const saved = found.find((p) => p.name === savedName);
        // Both state updates are synchronous — React batches them into one render
        setProjects(found);
        setSelectedProject(saved ?? found[0] ?? null);
      } catch (err) {
        showToast({ style: Toast.Style.Failure, title: "Scan Error", message: String(err) });
      }
    })();
  }, [projectsPath]);

  // Fetch commits when project changes
  useEffect(() => {
    if (!selectedProject) {
      setCommits([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    fetchCommits(selectedProject.path, count)
      .then(setCommits)
      .catch((err) => {
        showToast({ style: Toast.Style.Failure, title: "Git Error", message: String(err) });
        setCommits([]);
      })
      .finally(() => setIsLoading(false));
  }, [selectedProject, count]);

  // Debounce search
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setFilteredText(searchText), 50);
    return () => clearTimeout(debounceRef.current);
  }, [searchText]);

  const filtered = filteredText
    ? commits.filter((c) => c.message.toLowerCase().includes(filteredText.toLowerCase()))
    : commits;

  const toggle = useCallback(async (key: string, current: boolean, setter: (v: boolean) => void) => {
    const next = !current;
    setter(next);
    await LocalStorage.setItem(key, next);
  }, []);

  const selectProject = useCallback(async (name: string) => {
    const project = projects.find((p) => p.name === name);
    if (!project) return;
    setSelectedProject(project);
    await LocalStorage.setItem(STORAGE_KEYS.selectedProject, project.name);
  }, [projects]);

  function buildAccessories(c: Commit): List.Item.Accessory[] {
    const acc: List.Item.Accessory[] = [];
    if (showSha) acc.push({ text: c.shortSha });
    if (showInitials) acc.push({ text: c.initials });
    if (showDate) acc.push({ text: relativeTime ? formatRelative(c.date) : formatDate(c.date) });
    return acc;
  }

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search commits..."
      searchBarAccessory={
        <List.Dropdown
          tooltip="Select Project"
          value={selectedProject?.name ?? ""}
          onChange={selectProject}
        >
          {projects.map((p) => (
            <List.Dropdown.Item key={p.path} title={p.name} value={p.name} />
          ))}
        </List.Dropdown>
      }
    >
      {!selectedProject && !isLoading && (
        <List.EmptyView title="No Git Repositories Found" description={`No repositories found in ${projectsPath}`} />
      )}
      {filtered.map((c) => (
        <List.Item
          key={c.fullSha}
          title={c.message}
          accessories={buildAccessories(c)}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Short SHA" content={c.shortSha} />
              <Action.CopyToClipboard
                title="Copy Message"
                content={c.message}
                shortcut={{ modifiers: ["cmd"], key: "m" }}
              />
              <Action.CopyToClipboard
                title="Copy Full SHA"
                content={c.fullSha}
                shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
              />
              <ActionPanel.Submenu title="Display Options" icon={Icon.Eye}>
                <Action
                  title={showSha ? "Hide SHA" : "Show SHA"}
                  icon={Icon.Code}
                  onAction={() => toggle(STORAGE_KEYS.showSha, showSha, setShowSha)}
                />
                <Action
                  title={showInitials ? "Hide Initials" : "Show Initials"}
                  icon={Icon.Person}
                  onAction={() => toggle(STORAGE_KEYS.showInitials, showInitials, setShowInitials)}
                />
                <Action
                  title={showDate ? "Hide Date" : "Show Date"}
                  icon={Icon.Calendar}
                  onAction={() => toggle(STORAGE_KEYS.showDate, showDate, setShowDate)}
                />
                <Action
                  title={relativeTime ? "Show Absolute Date" : "Show Relative Time"}
                  icon={Icon.Clock}
                  onAction={() => toggle(STORAGE_KEYS.relativeTime, relativeTime, setRelativeTime)}
                />
              </ActionPanel.Submenu>
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}
