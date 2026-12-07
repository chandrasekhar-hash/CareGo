import type { LucideIcon } from "lucide-react";
import {
  Accessibility,
  Activity,
  Baby,
  Bone,
  Brain,
  Droplets,
  Ear,
  Eye,
  FlaskConical,
  GitBranch,
  Heart,
  HeartHandshake,
  HeartPulse,
  HelpCircle,
  Layers,
  Pill,
  Scale,
  ShieldPlus,
  Siren,
  Smile,
  Sparkles,
  Stethoscope,
  Users,
  Wind,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  HeartPulse,
  Bone,
  ShieldPlus,
  Brain,
  HeartHandshake,
  Pill,
  Droplets,
  Activity,
  Baby,
  Heart,
  Wind,
  Ear,
  Eye,
  Smile,
  Sparkles,
  Layers,
  Stethoscope,
  Scale,
  Users,
  Accessibility,
  FlaskConical,
  GitBranch,
  Siren,
  HelpCircle,
};

export function DepartmentIcon({
  iconName,
  size = 16,
}: {
  iconName: string;
  size?: number;
}) {
  const Icon = ICON_MAP[iconName] || Stethoscope;
  return <Icon size={size} aria-hidden="true" />;
}
