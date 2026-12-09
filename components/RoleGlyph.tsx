import {
  BookOpen, BowArrow, Crown, Droplet, Eye, EyeOff, Fingerprint, Flame, FlaskRound,
  Flower2, Footprints, HeartHandshake, House, Link2, Medal, Moon, Music,
  PawPrint, ScanEye, ScrollText, Shield, Skull, Snowflake, Sword, VenetianMask,
  WandSparkles, type LucideIcon, type LucideProps,
} from "lucide-react";
import type { RoleId } from "@/lib/roles";

function WolfGlyph(props: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" {...props} fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <path d="m4 3 5 4 3-1 3 1 5-4-1 8 2 4-5 2-4 4-4-4-5-2 2-4Z" />
      <path d="m7 12 2 1m8-1-2 1m-4 4 1-1 1 1" />
    </svg>
  );
}

const glyphs = {
  villager: House,
  seer: Eye,
  guard: Shield,
  witch: FlaskRound,
  hunter: BowArrow,
  cupid: HeartHandshake,
  elder: ScrollText,
  idiot: VenetianMask,
  prince: Crown,
  cursed: Droplet,
  lycan: Fingerprint,
  mason: Link2,
  littlegirl: ScanEye,
  medium: Flame,
  fox: Footprints,
  beartamer: PawPrint,
  apprentice: BookOpen,
  scapegoat: Skull,
  mayor: Medal,
  wolf: WolfGlyph,
  wolfchief: Crown,
  alphawolf: Moon,
  wolfcub: PawPrint,
  wolfseer: EyeOff,
  minion: VenetianMask,
  sorcerer: WandSparkles,
  whitewolf: Snowflake,
  tanner: Flower2,
  serialkiller: Sword,
  piper: Music,
} satisfies Partial<Record<RoleId, LucideIcon | typeof WolfGlyph>>;

export function RoleGlyph({ id }: { id: RoleId }) {
  const Glyph = (glyphs as Partial<Record<RoleId, LucideIcon | typeof WolfGlyph>>)[id] ?? ScrollText;
  return <Glyph className="deck-role-glyph" width={18} height={18} strokeWidth={1.6} aria-hidden="true" />;
}
