import { useRef, useState, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  // Comma-separated extensions, such as ".md,.txt".
  accept: string;
  // Name of the hidden file input.
  inputLabel: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  // Text of the button.
  children: ReactNode;
};

// Every "choose a file" action looks like this: drop the file on the area or use the button.
const FileDropZone = ({ accept, inputLabel, onFile, disabled, children }: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  // The input filters by itself, a dropped file does not.
  const dropped = (file: File | undefined) => {
    if (!file || disabled) return;
    if (accept.split(",").some((extension) => file.name.toLowerCase().endsWith(extension))) onFile(file);
    else toast.error(`Use a ${accept.split(",").join(" or ")} file.`);
  };

  return (
    <div
      className={cn("flex w-full flex-col items-center gap-2 rounded-md border-2 border-dashed px-4 py-5 transition-colors", over && "border-primary bg-primary/5")}
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); dropped(e.dataTransfer.files[0]); }}
    >
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
        <Upload className="mr-2 h-4 w-4" />{children}
      </Button>
      <p className="text-sm text-muted-foreground">or drag the file here</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        aria-label={inputLabel}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so that picking the same file again still counts.
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </div>
  );
};

export default FileDropZone;
