/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Projects Directory - Path to directory containing Git repositories */
  "projectsPath": string,
  /** Commit Count - Number of commits to load (default 200) */
  "commitCount": string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `recent-commits` command */
  export type RecentCommits = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `recent-commits` command */
  export type RecentCommits = {}
}

