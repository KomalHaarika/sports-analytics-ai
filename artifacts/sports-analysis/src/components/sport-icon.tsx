import { cn } from "@/lib/utils";

interface SportIconProps {
  sport: string;
  className?: string;
}

export function SportIcon({ sport, className }: SportIconProps) {
  // Simple initials fallback if we don't have SVGs
  const getInitials = (name: string) => name.substring(0, 2).toUpperCase();

  const colors: Record<string, string> = {
    badminton: "bg-blue-500/10 text-blue-500",
    tennis: "bg-green-500/10 text-green-500",
    volleyball: "bg-orange-500/10 text-orange-500",
    basketball: "bg-orange-600/10 text-orange-600",
  };

  const colorClass = colors[sport.toLowerCase()] || "bg-gray-500/10 text-gray-500";

  return (
    <div className={cn("flex items-center justify-center rounded-md font-bold text-xs", colorClass, className)}>
      {getInitials(sport)}
    </div>
  );
}
