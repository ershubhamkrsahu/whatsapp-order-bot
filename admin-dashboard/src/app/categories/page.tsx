"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Pencil, Trash } from "lucide-react";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [isOpen, setIsOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "" });

  async function loadData() {
    try {
      const [catData, prodData] = await Promise.all([
        api.get("/admin/categories"),
        api.get("/admin/products"),
      ]);
      setCategories(catData.categories);
      setProducts(prodData.products);
    } catch (e) {
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleOpenDialog(category?: any) {
    if (category) {
      setEditId(category.id);
      setFormData({ name: category.name });
    } else {
      setEditId(null);
      setFormData({ name: "" });
    }
    setIsOpen(true);
  }

  async function handleSave() {
    try {
      if (editId) {
        await api.put(`/admin/categories/${editId}`, formData);
        toast.success("Category updated");
      } else {
        await api.post("/admin/categories", formData);
        toast.success("Category created");
      }
      setIsOpen(false);
      loadData();
    } catch (e: any) {
      toast.error(e.message || "Failed to save category");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Are you sure? This may break products linked to this category.")) return;
    try {
      await api.delete(`/admin/categories/${id}`);
      toast.success("Category deleted");
      loadData();
    } catch (e: any) {
      toast.error("Failed to delete category");
    }
  }

  return (
    <div className="flex-1 space-y-6 p-8 pt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold tracking-tight">Categories</h2>
        
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger onClick={() => handleOpenDialog()} className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" /> Add Category
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editId ? "Edit Category" : "Add Category"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Category Name</Label>
                <Input value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} />
              </div>
              <button onClick={handleSave} className="w-full rounded-md bg-primary px-4 py-2 text-primary-foreground">Save</button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6">Name</TableHead>
                <TableHead>Products Count</TableHead>
                <TableHead className="text-right pr-6">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-4">Loading...</TableCell>
                </TableRow>
              ) : categories.map((category) => {
                const count = products.filter(p => p.categoryId === category.id).length;
                return (
                  <TableRow key={category.id}>
                    <TableCell className="pl-6 font-medium">{category.name}</TableCell>
                    <TableCell>{count} items</TableCell>
                    <TableCell className="text-right pr-6">
                      <button onClick={() => handleOpenDialog(category)} className="p-2 text-muted-foreground hover:text-primary"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => handleDelete(category.id)} className="p-2 text-muted-foreground hover:text-red-500"><Trash className="h-4 w-4" /></button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
