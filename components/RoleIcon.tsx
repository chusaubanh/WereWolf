import {
  Axe, BedSingle, Bell, Biohazard, Bird, BookOpen, BowArrow,
  Castle, ChevronsUp, Church, CloudMoon, CookingPot, Copy, Crown,
  Dices, Drama, Droplet, Eclipse, Eye, Flame, FlaskRound,
  Flower2, Footprints, Ghost, Glasses, Hammer, Hand, Heart,
  HeartCrack, Hourglass, Landmark, MoonStar, Mountain, Music, PawPrint,
  ScanEye, Search, Shield, ShieldPlus, Skull, Smile, Snowflake,
  Sparkles, Target, Telescope, TreePine, Wand, WandSparkles, Wheat,
  Wine, Zap,
  createLucideIcon, type LucideIcon,
} from "lucide-react";
import type { RoleId } from "@/lib/roles";

const Wolf = createLucideIcon("Wolf", [
  ["path", { d: "M3 3l5.5 3L12 5l3.5 1L21 3l-1 7 2 3-5 3-5 6-5-6-5-3 2-3Z", key: "head" }],
  ["path", { d: "m7 11 2 1m8-1-2 1m-4 5h2", key: "face" }],
]);
const Fox = createLucideIcon("Fox", [
  ["path", { d: "M2 3l7 5h6l7-5-2 10-8 8-8-8Z", key: "head" }],
  ["path", { d: "m4 13 5 1 3 7 3-7 5-1", key: "snout" }],
]);

const symbols = {
  villager: Wheat,
  seer: Eye,
  guard: Shield,
  witch: FlaskRound,
  hunter: BowArrow,
  cupid: Heart,
  elder: TreePine,
  idiot: Drama,
  prince: Castle,
  cursed: Eclipse,
  lycan: MoonStar,
  mason: Hammer,
  littlegirl: Flower2,
  medium: Flame,
  fox: Fox,
  beartamer: PawPrint,
  apprentice: BookOpen,
  scapegoat: Target,
  mayor: Landmark,
  wolf: Wolf,
  wolfchief: Crown,
  alphawolf: ChevronsUp,
  wolfcub: Footprints,
  wolfseer: ScanEye,
  minion: Hand,
  sorcerer: WandSparkles,
  whitewolf: Snowflake,
  tanner: Axe,
  serialkiller: Skull,
  piper: Music,
  auraseer: Sparkles,
  mysticseer: Telescope,
  beholder: Glasses,
  pi: Search,
  diseased: Biohazard,
  oldman: Hourglass,
  oldhag: CookingPot,
  spellcaster: Wand,
  toughguy: ShieldPlus,
  troublemaker: Zap,
  pacifist: Bird,
  ultimateidiot: Smile,
  ghost: Ghost,
  insomniac: BedSingle,
  priest: Church,
  martyr: HeartCrack,
  lonewolf: Mountain,
  dreamwolf: CloudMoon,
  vampire: Droplet,
  cultleader: Bell,
  hoodlum: Dices,
  doppelganger: Copy,
  drunk: Wine,
} satisfies Record<RoleId, LucideIcon>;

export function RoleIcon({ id }: { id: RoleId }) {
  const Icon = symbols[id];
  return <Icon className="role-symbol" size="1em" strokeWidth={1.8} aria-hidden="true" />;
}
