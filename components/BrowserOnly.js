"use client";
import dynamic from "next/dynamic";

// Loaded in the browser only. The root layout is a server component, and those can no longer switch server rendering off themselves.
export const ChatWidget = dynamic(() => import("./ChatWidget"), { ssr: false });
export const Analytics = dynamic(() => import("./Analytics"), { ssr: false });
export const KeyboardHelper = dynamic(() => import("./KeyboardHelper"), { ssr: false });
