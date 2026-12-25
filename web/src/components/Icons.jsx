import {
  BarChart3,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  Film,
  GraduationCap,
  Heart,
  Layers,
  ListMusic,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  Mic,
  Minimize2,
  Moon,
  Music,
  PanelLeft,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  Shield,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Sun,
  Ticket,
  User,
  Volume2,
  X,
} from 'lucide-react';

function wrap(IconComponent, extra = {}) {
  return function WrappedIcon({ size = 20, strokeWidth = 1.9, ...rest }) {
    return (
      <IconComponent
        size={size}
        strokeWidth={strokeWidth}
        aria-hidden="true"
        {...extra}
        {...rest}
      />
    );
  };
}

export const BookOpenIcon = wrap(BookOpen);
export const HeartIcon = ({ filled = false, size = 20, strokeWidth = 1.9, ...rest }) => (
  <Heart
    size={size}
    strokeWidth={strokeWidth}
    fill={filled ? 'currentColor' : 'none'}
    aria-hidden="true"
    {...rest}
  />
);
export const BookmarkIcon = wrap(Bookmark);
export const SparklesIcon = wrap(Sparkles);
export const ChartIcon = wrap(BarChart3);
export const SettingsIcon = wrap(Settings);
export const ShieldIcon = wrap(Shield);
export const SearchIcon = wrap(Search);
export const SunIcon = wrap(Sun);
export const MoonIcon = wrap(Moon);
export const LogoutIcon = wrap(LogOut);
export const CollapseIcon = wrap(PanelLeft);
export const ArrowLeftIcon = wrap(ChevronLeft);
export const ArrowRightIcon = wrap(ChevronRight);
export const PlayIcon = wrap(Play, { fill: 'currentColor' });
export const PauseIcon = wrap(Pause, { fill: 'currentColor' });
export const ReplayIcon = wrap(RotateCcw);
export const VolumeIcon = wrap(Volume2);
export const CloseIcon = wrap(X);
export const SlidersIcon = wrap(SlidersHorizontal);
export const MaximizeIcon = wrap(Maximize2);
export const MinimizeIcon = wrap(Minimize2);
export const UserIcon = wrap(User);
export const LockIcon = wrap(Lock);
export const EyeIcon = wrap(Eye);
export const EyeOffIcon = wrap(EyeOff);
export const TicketIcon = wrap(Ticket);
export const SmileIcon = wrap(Smile);
export const MicIcon = wrap(Mic);
export const MailIcon = wrap(Mail);
export const DownloadIcon = wrap(Download);
export const GraduationIcon = wrap(GraduationCap);
export const MusicIcon = wrap(Music);
export const FilmIcon = wrap(Film);
export const LayersIcon = wrap(Layers);
export const CheckCircleIcon = wrap(CheckCircle2);
export const ClockIcon = wrap(Clock);
export const RepeatIcon = wrap(Repeat);
export const SkipBackIcon = wrap(SkipBack);
export const SkipForwardIcon = wrap(SkipForward);
export const ListMusicIcon = wrap(ListMusic);
