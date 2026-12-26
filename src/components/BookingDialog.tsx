"use client";

import { useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAuth } from "@/context/AuthContext";
import { bookingFormSchema } from "@/lib/schemas";
import type { Hotel } from "@/lib/schemas";
import { cn } from "@/lib/utils";

interface BookingDialogProps {
  open: boolean;
  onClose: () => void;
  tripId: string;
  hotels: Hotel[];
  destination: string;
}

export function BookingDialog({
  open,
  onClose,
  tripId,
  hotels,
  destination,
}: BookingDialogProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [date, setDate] = useState<Date>();

  const [form, setForm] = useState({
    fullName: user?.displayName ?? "",
    email: user?.email ?? "",
    phone: "",
    travelers: 1,
    preferredHotel: "",
    specialRequests: "",
  });

  function updateForm(key: string, value: string | number) {
    setForm((p) => ({ ...p, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!date) {
      setError("Please select a travel date.");
      return;
    }

    const payload = {
      tripId,
      ...form,
      travelDate: format(date, "yyyy-MM-dd"),
    };

    const parsed = bookingFormSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid form data");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to submit booking");
      setSuccess(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-md">
          <div className="flex flex-col items-center text-center py-8 gap-4">
            <div className="text-5xl">✅</div>
            <DialogTitle>Booking Request Sent!</DialogTitle>
            <DialogDescription>
              We&apos;ve received your booking request for{" "}
              <strong>{destination}</strong>. Check your email for confirmation.
              Our team will get back to you within 24 hours.
            </DialogDescription>
            <Button onClick={onClose} className="mt-2">
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Book this trip</DialogTitle>
          <DialogDescription>
            Fill in your details and we&apos;ll confirm your booking to{" "}
            <strong>{destination}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div>
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              value={form.fullName}
              onChange={(e) => updateForm("fullName", e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => updateForm("email", e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone (with country code)</Label>
              <Input
                id="phone"
                placeholder="+1 555 000 0000"
                value={form.phone}
                onChange={(e) => updateForm("phone", e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Travel start date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={setDate}
                    disabled={(d) => d < new Date()}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label htmlFor="travelers">Number of travelers</Label>
              <Input
                id="travelers"
                type="number"
                min={1}
                max={20}
                value={form.travelers}
                onChange={(e) =>
                  updateForm("travelers", parseInt(e.target.value) || 1)
                }
                required
              />
            </div>
          </div>

          <div>
            <Label>Preferred hotel</Label>
            <Select
              value={form.preferredHotel}
              onValueChange={(v) => updateForm("preferredHotel", v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a hotel" />
              </SelectTrigger>
              <SelectContent>
                {hotels.map((h) => (
                  <SelectItem key={h.name} value={h.name}>
                    {h.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="specialRequests">Special requests (optional)</Label>
            <Textarea
              id="specialRequests"
              placeholder="Dietary requirements, accessibility needs, room preferences..."
              value={form.specialRequests}
              onChange={(e) => updateForm("specialRequests", e.target.value)}
              rows={3}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button type="submit" className="w-full h-11" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              "Submit Booking Request"
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
