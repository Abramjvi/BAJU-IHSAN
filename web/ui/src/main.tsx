import * as React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import ClothingRailHero, { type GarmentKind, type RailGarment } from "@/components/ui/product-rail-gallery";
import { cn } from "@/lib/utils";

type Produk = {
  sku: string;
  band: string;
  desain: string;
  ukuran: string;
  warna: string;
  harga_jual: number;
  sisa: number;
  status_stok: string;
  terjual: number;
};

const LABELS = { front: "Depan", back: "Belakang", close: "Tutup", show: "Tampilkan" };
const MAX_PER_RAIL = 12;

const COLORS: Record<string, string> = {
  hitam: "#16181b", putih: "#efebe2", krem: "#e7dcc3", abu: "#8d9399", merah: "#b3261e", maroon: "#6e1f2b",
  biru: "#2f5fb3", navy: "#1f2f55", hijau: "#2f6b45", olive: "#758151", kuning: "#d9a521", coklat: "#6b4a33",
  ungu: "#6a4c93", oranye: "#d9692b", pink: "#d98aa6",
};

function colorOf(warna: string) {
  const w = warna.toLowerCase();
  for (const key of Object.keys(COLORS)) if (w.includes(key)) return COLORS[key];
  return "#3a3f47";
}

function kindOf(text: string): GarmentKind {
  const t = text.toLowerCase();
  if (/hoodie|zip/.test(t)) return "hoodie";
  if (/jaket|jacket|denim/.test(t)) return "jacket";
  if (/kemeja|shirt|flannel/.test(t)) return "shirt";
  if (/sweat|crewneck|longsleeve|long sleeve|lengan panjang/.test(t)) return "knit";
  return "tee";
}

const rupiahSingkat = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));

function toItem(p: Produk): RailGarment {
  return {
    id: p.sku,
    name: `${p.band} · ${p.desain} (${p.ukuran})`,
    kind: kindOf(`${p.desain} ${p.band}`),
    color: colorOf(p.warna),
    tag: rupiahSingkat(p.harga_jual),
    description: `${p.desain} oleh ${p.band}. Rp ${p.harga_jual.toLocaleString("id-ID")}.`,
    details: [`SKU ${p.sku}`, `Ukuran ${p.ukuran || "-"}`, p.warna || "Tanpa warna", `Stok ${p.sisa}`, ...(p.status_stok !== "Aman" ? [p.status_stok] : [])],
  };
}

function App() {
  const [produk, setProduk] = React.useState<Produk[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [picked, setPicked] = React.useState<string>("");

  React.useEffect(() => {
    fetch(new URL("../api.php?a=crud&e=produk", window.location.href))
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setProduk(d.rows as Produk[]);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const bands = React.useMemo(() => [...new Set((produk ?? []).map((p) => p.band || "Tanpa band"))].sort(), [produk]);
  const band = bands.includes(picked) ? picked : (bands[0] ?? "");
  const setBand = setPicked;

  const shown = React.useMemo(() => (produk ?? []).filter((p) => (p.band || "Tanpa band") === band), [produk, band]);
  const items = React.useMemo(() => shown.slice(0, MAX_PER_RAIL).map(toItem), [shown]);

  if (error) return <p className="p-8 text-sm text-red-700">Gagal memuat produk: {error}</p>;
  if (!produk) return <p className="p-8 text-sm text-muted-foreground">Memuat...</p>;
  if (!produk.length) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="text-sm text-muted-foreground">Belum ada produk. Tambahkan produk di menu <b>Produk &amp; stok</b> atau muat data contoh di Pengaturan, lalu buka katalog lagi.</p>
      </div>
    );
  }

  return (
    <div className="min-h-svh">
      <nav aria-label="Pilih band" className="flex flex-wrap justify-center gap-2 px-4 pt-6">
        {bands.map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setBand(b)}
            aria-pressed={b === band}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              b === band ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {b}
          </button>
        ))}
      </nav>
      <ClothingRailHero
        key={band}
        items={items}
        hanger="wood"
        autoplay
        labels={LABELS}
        eyebrow={`${shown.length} SKU · ${band}`}
        heading={`Koleksi ${band}`}
        caption="Arahkan kursor ke baju untuk memutarnya, klik untuk melihat detail dan sisi belakang."
        action={
          shown.length > MAX_PER_RAIL ? (
            <p className="text-xs text-muted-foreground">Menampilkan {MAX_PER_RAIL} dari {shown.length} SKU. Lihat semuanya di Produk &amp; stok.</p>
          ) : null
        }
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
