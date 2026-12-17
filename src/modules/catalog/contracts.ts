export interface ProductCategoryDTO {
  id: string;
  venueId: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductDTO {
  id: string;
  venueId: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceCents: number;
  isAvailable: boolean;
  sortOrder: number;
}
