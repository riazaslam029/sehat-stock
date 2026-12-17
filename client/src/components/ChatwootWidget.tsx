import React, { useEffect } from "react";
import { apiRequest } from "../services/api";
import { useAuth } from "../context/AuthContext";

declare global {
  interface Window {
    chatwootSettings?: Record<string, unknown>;
    chatwootSDK?: { run: (cfg: { websiteToken: string; baseUrl: string }) => void };
    $chatwoot?: {
      setUser: (id: string, user: Record<string, unknown>) => void;
      setCustomAttributes: (attrs: Record<string, unknown>) => void;
      toggle: (state?: "open" | "close") => void;
    };
  }
}

export const ChatwootWidget: React.FC<{ pharmacySlug?: string }> = ({ pharmacySlug }) => {
  const { user } = useAuth();

  useEffect(() => {
    let cancelled = false;
    const identifier = user?.actorType === "CUSTOMER" ? `${user.tenantId}:${user.id}` : "";

    apiRequest<{
      data: {
        configured: boolean;
        baseUrl: string | null;
        websiteToken: string | null;
        identifierHash: string | null;
      };
    }>(`/integrations/chatwoot/widget-config?identifier=${encodeURIComponent(identifier)}`)
      .then((res) => {
        if (cancelled || !res.data.configured || !res.data.baseUrl || !res.data.websiteToken) return;
        const { baseUrl, websiteToken, identifierHash } = res.data;

        window.chatwootSettings = {
          position: "right",
          type: "standard",
          launcherTitle: "Pharmacy Support",
        };

        const existingScript = document.getElementById("chatwoot-sdk-script");
        const initSdk = () => {
          if (!window.$chatwoot) {
            window.chatwootSDK?.run({ websiteToken, baseUrl });
          }
          if (user?.actorType === "CUSTOMER" && window.$chatwoot) {
            window.$chatwoot.setUser(identifier, {
              email: user.email,
              name: user.name,
              ...(identifierHash ? { identifier_hash: identifierHash } : {}),
            });
            window.$chatwoot.setCustomAttributes({
              tenantId: user.tenantId || "",
              pharmacySlug: pharmacySlug || "",
            });
          }
        };

        if (!existingScript) {
          const script = document.createElement("script");
          script.id = "chatwoot-sdk-script";
          script.src = `${baseUrl.replace(/\/$/, "")}/packs/js/sdk.js`;
          script.defer = true;
          script.async = true;
          script.onload = initSdk;
          document.body.appendChild(script);
        } else {
          initSdk();
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user, pharmacySlug]);

  return null;
};
