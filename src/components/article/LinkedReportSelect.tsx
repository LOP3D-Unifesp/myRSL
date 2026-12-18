import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuthUserId } from "@/contexts/auth-user-id";
import { fetchReportOptions } from "@/lib/articles";

type Props = { articleId: string; value: string; onChange: (value: string) => void };

const NONE = "none";

export function LinkedReportSelect({ articleId, value, onChange }: Props) {
  const userId = useAuthUserId();
  const { data } = useQuery({
    queryKey: ["report-options", userId] as const,
    queryFn: fetchReportOptions,
    enabled: Boolean(userId),
  });
  const options = (Array.isArray(data) ? data : []).filter((item) => item.id !== articleId);

  return (
    <div className="space-y-2">
      <Label className="text-sm">Same cohort or device as (primary report)</Label>
      <Select value={value || NONE} onValueChange={(next) => onChange(next === NONE ? "" : next)}>
        <SelectTrigger aria-label="Primary report"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Not linked</SelectItem>
          {options.map((item) => (
            <SelectItem key={item.id} value={item.id}>{[item.study_id, item.title].filter(Boolean).join(" · ") || "Untitled"}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
