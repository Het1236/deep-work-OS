// The one list of pages, used by the side menu and by search.
import { Activity, BookOpen, Brain, Calendar, CheckCircle2, Database, Dumbbell, FolderKanban, Home, Library, Play, Settings, Sparkles, Target, Timer, Trophy, Users, Wallet, type LucideIcon } from 'lucide-react'

export type NavItem = { label: string; href: string; icon: LucideIcon; keywords?: string }
export const NAV: { title: string | null; items: NavItem[] }[] = [
  { title: null, items: [
    { label: 'Home', href: '/', icon: Home, keywords: 'dashboard' },
    { label: 'Budget', href: '/budget', icon: Wallet, keywords: 'money expense finance' },
    { label: 'Fitness', href: '/fitness', icon: Dumbbell, keywords: 'gym run meals protein' },
    { label: 'Library', href: '/library', icon: Library, keywords: 'books reading haveli' },
  ] },
  { title: 'Today', items: [
    { label: 'Plan', href: '/plan', icon: Calendar, keywords: 'planner calendar gtd tasks inbox next actions weekly review time blocks' },
    { label: 'Focus Timer', href: '/timer', icon: Timer, keywords: 'session pomodoro' },
    { label: 'Habits', href: '/habits', icon: CheckCircle2 },
    { label: 'Journals', href: '/journal', icon: BookOpen },
  ] },
  { title: 'Bigger picture', items: [
    { label: 'Your week', href: '/week', icon: Play, keywords: 'weekly story summary look back' },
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
