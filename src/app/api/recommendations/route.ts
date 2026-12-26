import { NextRequest, NextResponse } from "next/server";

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

const mockPlaces: Record<string, PlaceResult[]> = {
  default: [
    {
      name: "Grand Hotel & Spa",
      type: "lodging",
      distance: 200,
      travelTime: "0.2 km (3 min walk)",
      rating: 4.8,
      photos: ["https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600"],
      reviews: [{ author: "Alice", rating: 5, text: "Amazing service and location!" }],
      address: "123 Central Avenue, Downtown",
      coordinates: { lat: 48.8566, lng: 2.3522 },
      openingHours: "Open 24 hours",
      phoneNumber: "+1 555-0192",
    },
    {
      name: "Artisan Coffee Roasters",
      type: "cafe",
      distance: 350,
      travelTime: "0.3 km (4 min walk)",
      rating: 4.6,
      photos: ["https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=600"],
      reviews: [{ author: "Bob", rating: 4, text: "Best espresso in town." }],
      address: "45 Market Street",
      coordinates: { lat: 48.857, lng: 2.353 },
      openingHours: "7:00 AM - 7:00 PM",
      phoneNumber: "+1 555-0143",
    },
    {
      name: "Historic City Museum",
      type: "tourist_attraction",
      distance: 800,
      travelTime: "0.8 km (10 min walk)",
      rating: 4.7,
      photos: ["https://images.unsplash.com/photo-1565064803251-d41a77764b4b?w=600"],
      reviews: [{ author: "Charlie", rating: 5, text: "Incredible historical exhibits." }],
      address: "10 Museum Square",
      coordinates: { lat: 48.859, lng: 2.358 },
      openingHours: "9:00 AM - 5:00 PM",
      phoneNumber: "+1 555-0199",
    },
    {
      name: "Bistro de la Ville",
      type: "restaurant",
      distance: 500,
      travelTime: "0.5 km (6 min walk)",
      rating: 4.9,
      photos: ["https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600"],
      reviews: [{ author: "Diana", rating: 5, text: "Exquisite local cuisine!" }],
      address: "78 Gourmet Boulevard",
      coordinates: { lat: 48.855, lng: 2.350 },
      openingHours: "12:00 PM - 10:30 PM",
      phoneNumber: "+1 555-0122",
    },
    {
      name: "Botanical Gardens",
      type: "tourist_attraction",
      distance: 1200,
      travelTime: "1.2 km (15 min walk)",
      rating: 4.5,
      photos: ["https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?w=600"],
      reviews: [{ author: "Eve", rating: 4, text: "Very peaceful and green." }],
      address: "Park Avenue",
      coordinates: { lat: 48.860, lng: 2.360 },
      openingHours: "8:00 AM - 6:00 PM",
      phoneNumber: "+1 555-0188",
    },
  ],
};

export async function POST(request: NextRequest) {
  try {
    const { location, days } = await request.json();

    if (!location || !days || days < 1 || days > 30) {
      return NextResponse.json(
        { error: "Invalid location or number of days" },
        { status: 400 }
      );
    }

    const recs = mockPlaces.default;

    return NextResponse.json({
      location,
      days,
      coordinates: { lat: 48.8566, lng: 2.3522 },
      recommendations: recs,
      totalCount: recs.length,
    });
  } catch (error) {
    console.error("[recommendations]", error);
    return NextResponse.json(
      { error: "Failed to fetch recommendations" },
      { status: 500 }
    );
  }
}
