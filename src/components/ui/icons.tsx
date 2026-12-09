import type { Icon } from "@phosphor-icons/react/dist/lib/types";
import { ArrowClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowClockwise";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowCounterClockwise";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { ArrowUpIcon } from "@phosphor-icons/react/dist/ssr/ArrowUp";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { CircleNotchIcon } from "@phosphor-icons/react/dist/ssr/CircleNotch";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr/DownloadSimple";
import { FlaskIcon } from "@phosphor-icons/react/dist/ssr/Flask";
import { InfoIcon } from "@phosphor-icons/react/dist/ssr/Info";
import { KeyIcon } from "@phosphor-icons/react/dist/ssr/Key";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { PaperclipIcon } from "@phosphor-icons/react/dist/ssr/Paperclip";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import { PlugIcon } from "@phosphor-icons/react/dist/ssr/Plug";
import { ScissorsIcon } from "@phosphor-icons/react/dist/ssr/Scissors";
import { SidebarSimpleIcon } from "@phosphor-icons/react/dist/ssr/SidebarSimple";
import { SparkleIcon } from "@phosphor-icons/react/dist/ssr/Sparkle";
import { SquaresFourIcon } from "@phosphor-icons/react/dist/ssr/SquaresFour";
import { StopIcon } from "@phosphor-icons/react/dist/ssr/Stop";
import { TrashIcon } from "@phosphor-icons/react/dist/ssr/Trash";
import { UploadSimpleIcon } from "@phosphor-icons/react/dist/ssr/UploadSimple";
import { VideoCameraIcon } from "@phosphor-icons/react/dist/ssr/VideoCamera";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

interface IconProps {
  weight?: "regular" | "fill";
}

function make(Glyph: Icon) {
  return function AppIcon({ weight = "regular" }: IconProps) {
    return <Glyph size={16} weight={weight} aria-hidden="true" className="shrink-0" />;
  };
}

export const IconCompass = make(CompassIcon);
export const IconSpark = make(SparkleIcon);
export const IconScissors = make(ScissorsIcon);
export const IconStack = make(SquaresFourIcon);
export const IconHooks = make(FlaskIcon);
export const IconPlay = make(PlayIcon);
export const IconPause = make(PauseIcon);
export const IconCheck = make(CheckIcon);
export const IconX = make(XIcon);
export const IconUpload = make(UploadSimpleIcon);
export const IconDownload = make(DownloadSimpleIcon);
export const IconUndo = make(ArrowCounterClockwiseIcon);
export const IconSend = make(ArrowUpIcon);
export const IconStop = make(StopIcon);
export const IconTrash = make(TrashIcon);
export const IconKey = make(KeyIcon);
export const IconChevron = make(CaretDownIcon);
export const IconSearch = make(MagnifyingGlassIcon);
export const IconSidebar = make(SidebarSimpleIcon);
export const IconPaperclip = make(PaperclipIcon);
export const IconArrowRight = make(ArrowRightIcon);
export const IconArrowUpRight = make(ArrowUpRightIcon);
export const IconRefresh = make(ArrowClockwiseIcon);
export const IconCamera = make(VideoCameraIcon);
export const IconInfo = make(InfoIcon);
export const IconPlug = make(PlugIcon);
export const IconSpinner = make(CircleNotchIcon);

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <rect width="64" height="64" rx="16" fill="#fff" />
      <path fill="#000" d="M19 14h9v36h-9zM28 14h19v9H28zM28 28h13v9H28z" />
    </svg>
  );
}
