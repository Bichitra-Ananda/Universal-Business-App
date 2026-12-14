/**
 * Logical grouping section inside the application sidebar.
 */
export type NavSectionId = 'workspace' | 'modules' | 'system';

/**
 * Supported monochrome inline SVG icon identifiers rendered by navigation and UI components.
 */
export type NavIconName =
  'home' | 'dashboard' | 'users' | 'settings' | 'database' | 'layers' | 'list-checks' | 'wallet';

/**
 * Declarative navigation entry rendered inside the responsive sidebar.
 */
export interface NavItem {
  /** Stable unique identifier used for registration and deduplication. */
  readonly id: string;
  /** Visible navigation label. */
  readonly label: string;
  /** Angular Router path. */
  readonly route: string;
  /** Icon token rendered beside the label. */
  readonly icon: NavIconName;
  /** Sidebar group section. */
  readonly section: NavSectionId;
  /** Sort priority within its section (ascending). */
  readonly order: number;
  /** Optional status badge text (e.g., `'Phase 2'`). */
  readonly badge?: string;
  /** Marks route as not yet active/navigable when true. */
  readonly disabled?: boolean;
}

export interface NavSectionGroup {
  readonly id: NavSectionId;
  readonly title: string;
  readonly items: readonly NavItem[];
}
