import { createRoot } from "react-dom/client";
import App from "./shell";
import "@/app/globals.css";
import "./p1.css";

createRoot(document.getElementById("root")!).render(<App />);
