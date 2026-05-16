export default function Spinner({ size = 20 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 36 }}>
      <div style={{
        width: size, height: size,
        border: `2px solid var(--border)`,
        borderTopColor: "var(--accent)",
        borderRadius: "50%",
        animation: "cm-spin 0.65s linear infinite",
      }} />
      <style>{`@keyframes cm-spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
