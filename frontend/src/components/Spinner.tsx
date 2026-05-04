export default function Spinner({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center py-16 ${className}`}>
      <div className="w-6 h-6 border-2 border-line rounded-full animate-spin"
        style={{ borderTopColor: "#FF6B9D" }} />
    </div>
  );
}
