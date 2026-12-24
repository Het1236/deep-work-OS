// The one list of pages, used by the side menu and by search.
import { Activity, BookOpen, Brain, Calendar, CheckCircle2, ClipboardList, Database, Dumbbell, FolderKanban, Home, Inbox, Library, Settings, Sparkles, Target, Timer, Trophy, Users, Wallet, type LucideIcon } from 'lucide-react'

export type NavItem = { label: string; href: string; icon: LucideIcon; keywords?: string }
export const NAV: { title: string | null; items: NavItem[] }[] = [
  { title: null, items: [
    { label: 'Home', href: '/', icon: Home, keywords: 'dashboard' },
    { label: 'Budget', href: '/budget', icon: Wallet, keywords: 'money expense finance' },
    { label: 'Fitness', href: '/fitness', icon: Dumbbell, keywords: 'gym run meals protein' },
    { label: 'Library', href: '/library', icon: Library, keywords: 'books reading haveli' },
  ] },
  { title: 'Today', items: [
    { label: 'Planner', href: '/planner', icon: ClipboardList },
    { label: 'Calendar', href: '/calendar', icon: Calendar },
    { label: 'GTD', href: '/gtd', icon: Inbox, keywords: 'inbox tasks next actions' },
    { label: 'Focus Timer', href: '/timer', icon: Timer, keywords: 'session pomodoro' },
    { label: 'Habits', href: '/habits', icon: CheckCircle2 },
    { label: 'Journals', href: '/journal', icon: BookOpen },
  ] },
  { title: 'Bigger picture', items: [
    { label: 'Goals', href: '/goals', icon: Target },
    { label: 'Projects', href: '/projects', icon: FolderKanban },
    { label: 'Second Brain', href: '/second-brain', icon: Database, keywords: 'notes' },
    { label: 'Life Insights', href: '/life', icon: Activity, keywords: 'score correlations timeline' },
    { label: 'Scoreboard', href: '/scoreboard', icon: Trophy },
    { label: 'Evolution', href: '/evolution', icon: Brain },
    { label: 'AI Reports', href: '/ai-report', icon: Sparkles },
  ] },
  { title: 'More', items: [
    { label: 'Group', href: '/group', icon: Users },
    { label: 'Settings', href: '/settings', icon: Settings, keywords: 'telegram connect profile' },
  ] },
]
