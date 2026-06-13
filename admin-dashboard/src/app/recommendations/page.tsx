"use client";

import { useEffect, useState, useMemo } from "react";
import { api } from "@/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Loader2 } from "lucide-react";

interface User {
  id: string;
  phoneNumber: string;
  totalOrders: number;
}

interface RecommendationResult {
  product: { name: string };
  score: number;
  reason: string;
}

interface RecommendationResponse {
  topCategory: string | null;
  averageSpend: number;
  recommendations: RecommendationResult[];
}

export default function RecommendationsPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  
  const [recommendations, setRecommendations] = useState<RecommendationResponse | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  
  // Debug mode
  const [showDebug, setShowDebug] = useState(false);
  const [manualUserId, setManualUserId] = useState("");

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    if (selectedUserId) {
      fetchRecommendations(selectedUserId);
    }
  }, [selectedUserId]);

  const fetchUsers = async () => {
    try {
      const data = await api.get("/admin/users");
      setUsers(data || []);
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchRecommendations = async (userId: string) => {
    setLoadingRecs(true);
    try {
      const data = await api.get(`/dev/recommendations/${userId}`);
      setRecommendations(data);
    } catch (error) {
      console.error("Error fetching recommendations:", error);
      setRecommendations(null);
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleManualFetch = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualUserId.trim()) {
      setSelectedUserId(manualUserId.trim());
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter(
      (u) =>
        u.phoneNumber.includes(searchQuery) ||
        u.id.includes(searchQuery)
    );
  }, [users, searchQuery]);

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Recommendation Analytics</h1>
          <p className="text-muted-foreground mt-2">
            Analyze personalized recommendations and user behaviors.
          </p>
        </div>
        <Button variant="outline" onClick={() => setShowDebug(!showDebug)}>
          {showDebug ? "Hide Debug" : "Show Debug"}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle>Select User</CardTitle>
            <CardDescription>Search by phone number to load recommendations</CardDescription>
          </CardHeader>
          <CardContent>
            {showDebug && (
              <form onSubmit={handleManualFetch} className="flex gap-2 mb-4">
                <Input
                  placeholder="Paste User ID..."
                  value={manualUserId}
                  onChange={(e) => setManualUserId(e.target.value)}
                />
                <Button type="submit">Load</Button>
              </form>
            )}

            <div className="relative mb-4">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search phone number..."
                className="pl-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="border rounded-md max-h-[400px] overflow-y-auto bg-background/50">
              {loadingUsers ? (
                <div className="flex justify-center p-4">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="p-4 text-sm text-center text-muted-foreground">No users found.</div>
              ) : (
                <div className="flex flex-col">
                  {filteredUsers.map((user) => (
                    <button
                      key={user.id}
                      onClick={() => setSelectedUserId(user.id)}
                      className={`text-left px-4 py-3 text-sm hover:bg-muted transition-colors border-b last:border-0 ${
                        selectedUserId === user.id ? "bg-muted" : ""
                      }`}
                    >
                      <div className="font-medium">{user.phoneNumber}</div>
                      <div className="text-muted-foreground text-xs mt-1">
                        {user.totalOrders} order{user.totalOrders !== 1 ? 's' : ''}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Analytics</CardTitle>
            <CardDescription>
              {selectedUserId ? `Recommendations for ${users.find(u => u.id === selectedUserId)?.phoneNumber || selectedUserId}` : "Select a user to view analytics"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingRecs ? (
              <div className="flex flex-col items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
                <p className="text-muted-foreground">Generating recommendations...</p>
              </div>
            ) : !selectedUserId ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Search className="h-12 w-12 mb-4 opacity-20" />
                <p>No user selected.</p>
              </div>
            ) : recommendations ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="border rounded-lg p-4 bg-muted/20">
                    <div className="text-sm font-medium text-muted-foreground">Average Spend</div>
                    <div className="text-2xl font-bold mt-1">₹{recommendations.averageSpend?.toFixed(2) ?? '0.00'}</div>
                  </div>
                  <div className="border rounded-lg p-4 bg-muted/20">
                    <div className="text-sm font-medium text-muted-foreground">Favorite Category</div>
                    <div className="text-2xl font-bold mt-1">{recommendations.topCategory || "None"}</div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">Recommended Products</h3>
                  {recommendations.recommendations.length > 0 ? (
                    <div className="border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Product</TableHead>
                            <TableHead>Score</TableHead>
                            <TableHead>Reason</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {recommendations.recommendations.map((rec, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-medium">{rec.product.name}</TableCell>
                              <TableCell>
                                <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                                  {rec.score.toFixed(1)}
                                </span>
                              </TableCell>
                              <TableCell className="text-muted-foreground">{rec.reason}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <div className="p-8 border rounded-md text-center text-muted-foreground bg-muted/20">
                      No recommendations could be generated for this user.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <p>Failed to load recommendations.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
