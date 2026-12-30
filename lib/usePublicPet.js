"use client";
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { ensureSandbox } from "./sandbox";
import { stockPhoto } from "./stockPhoto";

// Practice-copy Benny. A shared link has to open even when the phone does not
// have the practice data, and the sample pet is not in the real database.
const SAMPLE_PUBLIC = {
  id: "pet-benny",
  name: "Benny",
  animal_type: "Dog",
  role: "Service animal",
  breed: "Dachshund",
  sex: "Male",
  color: "Red",
  weight_lb: null,
  date_of_birth: "2021-04-12",
  photo_url: stockPhoto("Dog"),
  photo_path: null,
  handler_name: "Sample Owner",
  passport_no: "PPG-000-0001",
  public_slug: "biscuit-sample",
  show_dob_on_public: true,
  show_sex_on_public: true,
  show_color_on_public: true,
  show_contact_on_public_id: true,
  emergency_contact_name: "Sample Owner",
  emergency_contact_phone: "555-0100",
  sample: true,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

// Loads only public fields: the pet (get_public_pet_id) and, if active, its lost report.
export default function usePublicPet(petId) {
  const [state, setState] = useState({ status: "loading", pet: null, lost: null });
  useEffect(() => {
    if (!UUID.test(petId) && !SLUG.test(petId)) return setState({ status: "notfound", pet: null, lost: null });
    ensureSandbox();
    if (petId === "biscuit-sample" || petId === "pet-benny") {
      return setState({ status: "ok", pet: SAMPLE_PUBLIC, lost: null });
    }
    const petReq = UUID.test(petId)
      ? supabase.rpc("get_public_pet_id", { pet_id: petId })
      : supabase.rpc("get_public_pet_by_slug", { slug: petId });
    petReq.then((p) => {
      const pet = Array.isArray(p.data) ? p.data[0] : p.data;
      if (p.error || !pet) return setState({ status: "notfound", pet: null, lost: null });
      return supabase.rpc("get_public_lost_report", { pet_id: pet.id }).then((l) => {
        const lost = Array.isArray(l.data) ? l.data[0] : l.data;
        setState({ status: "ok", pet, lost: lost || null });
      });
    }, () => setState({ status: "notfound", pet: null, lost: null }));
  }, [petId]);
  return state;
}
