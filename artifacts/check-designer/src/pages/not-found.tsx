import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { FileQuestion } from "lucide-react";

export default function NotFound() {
  const [, setLocation] = useLocation();
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 min-h-screen">
      <FileQuestion className="w-16 h-16 text-muted-foreground opacity-40" />
      <h1 className="text-2xl font-bold">Page Not Found</h1>
      <p className="text-muted-foreground">The page you're looking for doesn't exist.</p>
      <Button onClick={() => setLocation("/")} data-testid="button-go-home">Go Home</Button>
    </div>
  );
}
