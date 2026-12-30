import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Heart,
  Lock,
  Mail,
  Mic,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Smile,
  Sparkles,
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
export const SearchIcon = wrap(Search);
export const ArrowLeftIcon = wrap(ChevronLeft);
export const ArrowRightIcon = wrap(ChevronRight);
export const PlayIcon = wrap(Play, { fill: 'currentColor' });
export const PauseIcon = wrap(Pause, { fill: 'currentColor' });
export const ReplayIcon = wrap(RotateCcw);
export const VolumeIcon = wrap(Volume2);
export const CloseIcon = wrap(X);
export const UserIcon = wrap(User);
export const LockIcon = wrap(Lock);
export const EyeIcon = wrap(Eye);
export const EyeOffIcon = wrap(EyeOff);
export const TicketIcon = wrap(Ticket);
export const SmileIcon = wrap(Smile);
export const MicIcon = wrap(Mic);
export const MailIcon = wrap(Mail);
export const DownloadIcon = wrap(Download);
export const CheckCircleIcon = wrap(CheckCircle2);
export const RepeatIcon = wrap(Repeat);
export const SkipBackIcon = wrap(SkipBack);
export const SkipForwardIcon = wrap(SkipForward);
