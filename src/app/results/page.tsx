"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  MapPin,
  Star,
  Navigation,
  Phone,
  Clock,
  ArrowLeft,
  Hotel,
  Coffee,
  Utensils,
  Landmark,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import Image from "next/image";

interface PlaceResult {
  name: string;
  type: string;
  distance: number;
  travelTime: string;
  rating: number;
  photos: string[];
  reviews: Array<{ author: string; rating: number; text: string }>;
  address: string;
  coordinates: { lat: number; lng: number };
  openingHours?: string;
  phoneNumber?: string;
}

interface RecommendationData {
  location: string;
  days: number;
  coordinates: { lat: number; lng: number };
  recommendations: PlaceResult[];
  totalCount: number;
}

const categoryConfig = {
  cafe: { label: "Cafes", icon: Coffee, color: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  tourist_attraction: { label: "Attractions", icon: Landmark, color: "bg-blue-500/10 text-blue-600 border-blue-500/20" },
  lodging: { label: "Hotels", icon: Hotel, color: "bg-purple-500/10 text-purple-600 border-purple-500/20" },
  restaurant: { label: "Restaurants", icon: Utensils, color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
};

function getInitialData(searchParams: ReturnType<typeof useSearchParams>): RecommendationData | null {
  const dataParam = searchParams.get("data");
  if (!dataParam) return null;
  try {
    return JSON.parse(decodeURIComponent(dataParam));
  } catch {
    return null;
  }
}

function ResultsContent() {
  const searchParams = useSearchParams();
  const [data] = useState<RecommendationData | null>(() => getInitialData(searchParams));
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  if (!data) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-slate-100 max-w-md mx-auto">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl">
            ✈️
          </div>
          <h2 className="text-2xl font-bold mb-2">No results found</h2>
          <p className="text-muted-foreground mb-6 text-sm">
            We couldn&apos;t load your recommendations. Please try searching again.
          </p>
          <Link href="/">
            <Button className="w-full rounded-xl h-11">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Home
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const categories = [
    { value: "all", label: "All Places", count: data.recommendations.length },
    ...Object.entries(categoryConfig).map(([type, config]) => ({
      value: type,
      label: config.label,
      count: data.recommendations.filter((r) => r.type === type).length,
    })),
  ];

  const filteredResults =
    selectedCategory === "all"
      ? data.recommendations
      : data.recommendations.filter((r) => r.type === selectedCategory);

  return (
    <div className="flex flex-col min-h-screen bg-slate-50/50">
      <Navbar />

      <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-950 text-white py-16 px-6">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.15),transparent_50%)]" />
        <div className="container mx-auto max-w-7xl relative z-10">
          <Link
            href="/"
            className="inline-flex items-center text-sm font-medium text-slate-300 hover:text-white mb-6 transition-colors group bg-white/10 px-4 py-2 rounded-full backdrop-blur-md border border-white/10"
          >
            <ArrowLeft className="mr-2 h-4 w-4 transition-transform group-hover:-translate-x-1" />
            New Search
          </Link>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-blue-400 text-sm font-semibold mb-3">
                <Sparkles className="h-4 w-4" /> Curated Recommendations
              </div>
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight mb-3">
                {data.location}
              </h1>
              <p className="text-slate-300 text-lg">
                Handpicked top spots for your amazing {data.days}-day journey.
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur-xl border border-white/15 px-6 py-4 rounded-2xl">
              <span className="block text-2xl font-bold">{data.totalCount}</span>
              <span className="text-xs text-slate-300 uppercase tracking-wider">Total Places</span>
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 container mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-wrap items-center gap-3 mb-10">
          {categories.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-300 shadow-sm ${
                selectedCategory === cat.value
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-500/25 scale-105"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs ${
                  selectedCategory === cat.value
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {cat.count}
              </span>
            </button>
          ))}
        </div>

        {filteredResults.length === 0 ? (
          <div className="text-center py-24 bg-white rounded-3xl border border-slate-100 shadow-sm">
            <p className="text-slate-500 font-medium">
              No places found in this category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredResults.map((place, index) => {
              const config = categoryConfig[place.type as keyof typeof categoryConfig];
              const Icon = config?.icon ?? MapPin;

              return (
                <Card
                  key={index}
                  className="group overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="relative h-56 bg-slate-100 overflow-hidden">
                    {place.photos.length > 0 ? (
                      <Image
                        src={place.photos[0]}
                        alt={place.name}
                        fill
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                        unoptimized
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full text-slate-400">
                        <Icon className="h-16 w-16" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent opacity-60" />
                    
                    {config && (
                      <div className="absolute top-4 right-4">
                        <Badge
                          variant="outline"
                          className={`${config.color} backdrop-blur-md px-3 py-1 rounded-xl font-semibold shadow-md`}
                        >
                          <Icon className="h-3.5 w-3.5 mr-1.5 inline" />
                          {config.label}
                        </Badge>
                      </div>
                    )}

                    {place.rating > 0 && (
                      <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-slate-900/80 backdrop-blur-md text-amber-400 px-3 py-1.5 rounded-xl border border-white/10 text-sm font-bold shadow-lg">
                        <Star className="h-4 w-4 fill-amber-400" />
                        <span>{place.rating.toFixed(1)}</span>
                      </div>
                    )}
                  </div>

                  <CardContent className="p-6 space-y-4">
                    <div>
                      <h3 className="font-bold text-xl text-slate-900 group-hover:text-blue-600 transition-colors leading-snug mb-1">
                        {place.name}
                      </h3>
                      <p className="text-sm text-slate-500 flex items-start gap-1.5">
                        <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0 text-slate-400" />
                        <span className="line-clamp-2">{place.address}</span>
                      </p>
                    </div>

                    <div className="space-y-2.5 text-sm bg-slate-50/80 p-4 rounded-2xl border border-slate-100">
                      <div className="flex items-center gap-2.5 text-slate-600 font-medium">
                        <Navigation className="h-4 w-4 text-blue-500 flex-shrink-0" />
                        <span>{place.travelTime}</span>
                      </div>

                      {place.openingHours && (
                        <div className="flex items-start gap-2.5 text-slate-600">
                          <Clock className="h-4 w-4 text-indigo-500 mt-0.5 flex-shrink-0" />
                          <span className="text-xs">{place.openingHours}</span>
                        </div>
                      )}

                      {place.phoneNumber && (
                        <div className="flex items-center gap-2.5 text-slate-600">
                          <Phone className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                          <a
                            href={`tel:${place.phoneNumber}`}
                            className="text-primary hover:underline font-medium text-xs"
                          >
                            {place.phoneNumber}
                          </a>
                        </div>
                      )}
                    </div>

                    {place.reviews.length > 0 && (
                      <p className="text-xs text-slate-500 italic bg-amber-50/50 p-3 rounded-xl border border-amber-100/50">
                        &ldquo;{place.reviews[0].text}&rdquo; — {place.reviews[0].author}
                      </p>
                    )}

                    <Separator className="bg-slate-100" />

                    <Button
                      asChild
                      variant="outline"
                      className="w-full rounded-xl h-11 border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-600 transition-all duration-300 font-semibold"
                    >
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          place.name + " " + place.address
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="mr-2 h-4 w-4" />
                        View on Google Maps
                      </a>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-slate-50">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-slate-500 font-medium text-sm">Loading recommendations...</p>
          </div>
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
