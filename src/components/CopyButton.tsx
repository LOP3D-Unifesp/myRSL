import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Props = {
  label: string;
  // Built only when clicked.
  getText: () => string;
};

const CopyButton = ({ label, getText }: Props) => (
  <Button
    type="button"
    size="sm"
    variant="outline"
    onClick={async () => {
      try {
        await navigator.clipboard.writeText(getText());
        toast.success("Copied.");
      } catch {
        toast.error("Could not copy to the clipboard.");
      }
    }}
  >
    <Copy className="mr-2 h-4 w-4" />{label}
  </Button>
);

export default CopyButton;
