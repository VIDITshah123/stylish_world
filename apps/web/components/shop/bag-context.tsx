"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, setClientCsrfToken } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";

export interface CartItemDto {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantTitle: string;
  sku: string;
  imageUrl: string | null;
  qty: number;
  available: number;
  isUnavailable: boolean;
  exceedsStock: boolean;
  unitPricePaise: number;
  mrpPaise: number;
  lineTotalPaise: number;
  shippingClass: string;
}

export interface CartSnapshotDto {
  items: CartItemDto[];
  couponCode: string | null;
  couponError: string | null;
  freeShippingThresholdPaise: number | null;
  summary: {
    subtotalPaise: number;
    discountPaise: number;
    shippingPaise: number;
    taxPaise: number;
    totalPaise: number;
    couponApplied: string | null;
  };
}

export interface AuthUserDto {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  phone: string | null;
  role: string;
}

interface ShopContextValue {
  user: AuthUserDto | null;
  authLoading: boolean;
  cart: CartSnapshotDto | undefined;
  bagOpen: boolean;
  setBagOpen: (open: boolean) => void;
  addToBag: (variantId: string, qty?: number) => Promise<void>;
  updateQty: (itemId: string, qty: number) => Promise<void>;
  removeItem: (item: CartItemDto) => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  lastAddedItemId: string | null;
}

const ShopContext = React.createContext<ShopContextValue | null>(null);

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [bagOpen, setBagOpen] = React.useState(false);
  const [lastAddedItemId, setLastAddedItemId] = React.useState<string | null>(
    null,
  );

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        const res = await apiFetch<{
          user: AuthUserDto | null;
          csrfToken: string | null;
        }>("/api/v1/auth/session");
        setClientCsrfToken(res.csrfToken);
        return res.user;
      } catch {
        setClientCsrfToken(null);
        return null;
      }
    },
    staleTime: 60_000,
  });

  const cartQuery = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiFetch<CartSnapshotDto>("/api/v1/cart"),
    refetchOnWindowFocus: true,
  });

  const addToBag = React.useCallback(
    async (variantId: string, qty = 1) => {
      try {
        const updated = await apiFetch<CartSnapshotDto>("/api/v1/cart/items", {
          method: "POST",
          json: { variantId, qty },
        });
        queryClient.setQueryData(["cart"], updated);
        const added = updated.items.find((i) => i.variantId === variantId);
        if (added) setLastAddedItemId(added.id);
        setBagOpen(true);
        showToast({ message: "Added to bag" });
      } catch (err) {
        showToast({
          message:
            err instanceof Error ? err.message : "Could not add item to bag",
          isError: true,
        });
      }
    },
    [queryClient, showToast],
  );

  const updateQty = React.useCallback(
    async (itemId: string, qty: number) => {
      try {
        const updated = await apiFetch<CartSnapshotDto>(
          `/api/v1/cart/items/${itemId}`,
          {
            method: "PATCH",
            json: { qty },
          },
        );
        queryClient.setQueryData(["cart"], updated);
      } catch (err) {
        showToast({
          message:
            err instanceof Error ? err.message : "Could not update quantity",
          isError: true,
        });
      }
    },
    [queryClient, showToast],
  );

  const removeItem = React.useCallback(
    async (item: CartItemDto) => {
      const updated = await apiFetch<CartSnapshotDto>(
        `/api/v1/cart/items/${item.id}`,
        {
          method: "DELETE",
        },
      );
      queryClient.setQueryData(["cart"], updated);
      showToast({
        message: "Removed from bag",
        actionLabel: "Undo",
        onAction: () => {
          void addToBag(item.variantId, item.qty);
        },
      });
    },
    [addToBag, queryClient, showToast],
  );

  const applyCoupon = React.useCallback(
    async (code: string) => {
      const updated = await apiFetch<CartSnapshotDto>("/api/v1/cart/coupon", {
        method: "POST",
        json: { code },
      });
      queryClient.setQueryData(["cart"], updated);
      showToast({ message: `Code ${code.toUpperCase()} applied` });
    },
    [queryClient, showToast],
  );

  const removeCoupon = React.useCallback(async () => {
    const updated = await apiFetch<CartSnapshotDto>("/api/v1/cart/coupon", {
      method: "DELETE",
    });
    queryClient.setQueryData(["cart"], updated);
  }, [queryClient]);

  const refreshAuth = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["me"] });
    await queryClient.invalidateQueries({ queryKey: ["cart"] });
  }, [queryClient]);

  return (
    <ShopContext.Provider
      value={{
        user: meQuery.data ?? null,
        authLoading: meQuery.isLoading,
        cart: cartQuery.data,
        bagOpen,
        setBagOpen,
        addToBag,
        updateQty,
        removeItem,
        applyCoupon,
        removeCoupon,
        refreshAuth,
        lastAddedItemId,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
}

export function useShop() {
  const ctx = React.useContext(ShopContext);
  if (!ctx) throw new Error("useShop must be used inside ShopProvider");
  return ctx;
}
