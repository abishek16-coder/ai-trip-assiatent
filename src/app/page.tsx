"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlacesAutocomplete } from "@/components/PlacesAutocomplete";
import { GlobeMap } from "@/components/GlobeMap";
import { Loader2, MapPin, Calendar, Search, Sparkles } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [location, setLocation] = useState("");
  const [days, setDays] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!location.trim()) {
      setError("Please enter a location");
      return;
    }
    if (days < 1 || days > 30) {
      setError("Please enter between 1 and 30 days");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location, days }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Failed to get recommendations");
      }

      const params = new URLSearchParams({
        location,
        days: days.toString(),
        data: encodeURIComponent(JSON.stringify(data)),
      });
      router.push(`/results?${params}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />

      <section className="relative flex items-center justify-center min-h-[90vh] overflow-hidden bg-slate-950">
        <div className="absolute inset-0 opacity-50 transition-opacity duration-1000">
          <GlobeMap />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/30" />
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl animate-glow" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl animate-glow" />

        <div className="relative z-10 w-full max-w-3xl mx-auto px-6 text-center py-16">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md text-white text-xs sm:text-sm px-5 py-2 rounded-full mb-8 border border-white/20 shadow-2xl animate-float">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Discover breathtaking places instantly</span>
          </div>

          <h1 className="text-5xl sm:text-7xl font-extrabold text-white tracking-tight leading-[1.1] mb-6">
            Explore the world with{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-300">
              smart recommendations
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-slate-300 max-w-2xl mx-auto mb-12 font-normal leading-relaxed">
            Enter your destination and duration. We curate top-rated cafes, cultural landmarks, luxury hotels, and exquisite dining spots for your journey.
          </p>

          <form onSubmit={handleSubmit} className="transition-all duration-300">
            <div className="bg-slate-900/80 backdrop-blur-2xl border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-blue-500/10 space-y-6 text-left">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="block text-slate-200 text-sm font-semibold tracking-wide">
                    <MapPin className="inline h-4 w-4 mr-1.5 text-blue-400" />
                    Destination Location
                  </label>
                  <PlacesAutocomplete
                    value={location}
                    onChange={setLocation}
                    placeholder="e.g. Paris, France"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-slate-200 text-sm font-semibold tracking-wide">
                    <Calendar className="inline h-4 w-4 mr-1.5 text-indigo-400" />
                    Duration (Days)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={days}
                    onChange={(e) => setDays(parseInt(e.target.value) || 1)}
                    className="bg-white/5 border-white/10 text-white placeholder:text-slate-500 h-11 rounded-xl focus-visible:ring-blue-500"
                    placeholder="3"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm animate-shake">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={loading || !location.trim()}
                className="w-full h-14 text-base font-semibold rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-600 text-white shadow-xl shadow-blue-600/30 transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Curating best recommendations...
                  </>
                ) : (
                  <>
                    <Search className="mr-2 h-5 w-5" />
                    Explore Destination
                  </>
                )}
              </Button>
            </div>
          </form>

          <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-4 text-slate-400 text-sm">
            <div className="flex items-center justify-center gap-2 bg-white/5 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10">
              <span className="text-xl">☕</span> Cafes & Bakeries
            </div>
            <div className="flex items-center justify-center gap-2 bg-white/5 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10">
              <span className="text-xl">🏛️</span> Attractions
            </div>
            <div className="flex items-center justify-center gap-2 bg-white/5 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10">
              <span className="text-xl">🏨</span> Best Hotels
            </div>
            <div className="flex items-center justify-center gap-2 bg-white/5 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10">
              <span className="text-xl">🍽️</span> Restaurants
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
