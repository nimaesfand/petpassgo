"use client";
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

// Loads only public fields: the pet (get_public_pet_id) and, if active, its lost report.
// -> status: loading | ok | notfound (there is no such pet) | unavailable (we couldn't look: the code may be fine). again() looks once more.
export default function usePublicPet(petId) {
  const [state, setState] = useState({ status: "loading", pet: null, lost: null }), [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!UUID.test(petId) && !SLUG.test(petId)) return setState({ status: "notfound", pet: null, lost: null });
    const petReq = UUID.test(petId)
      ? supabase.rpc("get_public_pet_id", { pet_id: petId })
      : supabase.rpc("get_public_pet_by_slug", { slug: petId });
    petReq.then((p) => {
      const pet = Array.isArray(p.data) ? p.data[0] : p.data;
      if (p.error) return setState({ status: "unavailable", pet: null, lost: null });
      if (!pet) return setState({ status: "notfound", pet: null, lost: null });
      return supabase.rpc("get_public_lost_report", { pet_id: pet.id }).then((l) => {
        const lost = Array.isArray(l.data) ? l.data[0] : l.data;
        setState({ status: "ok", pet, lost: lost || null });
      });
    }).catch(() => setState({ status: "unavailable", pet: null, lost: null }));
  }, [petId, turn]);
  return { ...state, again: () => { setState({ status: "loading", pet: null, lost: null }); setTurn((n) => n + 1); } };
}
