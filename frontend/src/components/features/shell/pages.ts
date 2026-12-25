import {
  Bookmark,
  House,
  Library,
  MessageCircleQuestion,
  Search,
  Settings,
  Share2,
  Users,
} from 'lucide-react';

/** `key` is pressed after G to jump there. */
export const PAGES = [
  { href: '/home', label: 'Home', icon: House, key: 'h' },
  { href: '/ask', label: 'Ask', icon: MessageCircleQuestion, key: 'a' },
  { href: '/library', label: 'Library', icon: Library, key: 'l' },
  { href: '/map', label: 'Map', icon: Share2, key: 'm' },
  { href: '/notebook', label: 'Notebook', icon: Bookmark, key: 'n' },
  { href: '/search', label: 'Search', icon: Search, key: 's' },
  { href: '/team', label: 'Team', icon: Users, key: 't' },
  { href: '/workspace', label: 'Workspace', icon: Settings, key: 'w' },
];
