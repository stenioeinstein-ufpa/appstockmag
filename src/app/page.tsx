'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext'; 
import { Button } from '@/components/ui/button';
import { ArrowRight, Eye, EyeOff, Lock, Package, Shield, User } from 'lucide-react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LoadingScreen } from '@/components/loading/LoadingScreen';

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: authLoading, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && user) {
      router.push('/dashboard');
    }
  }, [user, authLoading, router]); 

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); 
    setIsLoggingIn(true);
    try {
      await login(email, password);
    } catch (err: any) {

    } finally {
      setIsLoggingIn(false);
    }
  };

  if (authLoading || user) {
    return (
      <LoadingScreen type="auth" 
        message="Autenticando usuário..." /> 
    );
  }

  const containerVariants = {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.5,
      }
    }
  };

  const floatingVariants = {
    animate: {
      y: [0, -10, 0],
      transition: {
        duration: 3,
        repeat: Infinity,
      }
    }
  };

  return (
    <>

      <div className="min-h-screen bg-background flex items-center justify-center p-6 relative overflow-hidden">
        {/* Background decorativo */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-1/2 -left-1/2 w-full h-full bg-gradient-to-br from-primary/5 to-transparent rounded-full blur-3xl"></div>
          <div className="absolute -bottom-1/2 -right-1/2 w-full h-full bg-gradient-to-tl from-primary/5 to-transparent rounded-full blur-3xl"></div>
        </div>

        {/* Elementos flutuantes decorativos */}
        <motion.div
          className="absolute top-20 left-20 opacity-20"
          variants={floatingVariants}
          animate="animate"
        >
          <Package className="h-8 w-8 text-primary" />
        </motion.div>

        <motion.div
          className="absolute bottom-20 right-20 opacity-20"
          variants={floatingVariants}
          animate="animate"
          transition={{ delay: 1 }}
        >
          <Shield className="h-6 w-6 text-primary" />
        </motion.div>

        <motion.div
          className="absolute top-1/2 right-10 opacity-20"
          variants={floatingVariants}
          animate="animate"
          transition={{ delay: 2 }}
        >
          <Lock className="h-5 w-5 text-primary" />
        </motion.div>

        {/* Card de Login */}
        <motion.div
          className="w-full max-w-md relative z-10"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          <Card className="backdrop-blur-sm py-6 bg-card/80 shadow-2xl border-border/50">
            <CardHeader className="space-y-6 text-center">
              {/* Logo */}
              <motion.div
                className="flex items-center justify-center gap-3"
                whileHover={{ scale: 1.05 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <div className="relative">
                  <div className="w-12 h-12 bg-gradient-to-br from-primary to-primary/70 rounded-xl flex items-center justify-center">
                    <Package className="h-7 w-7 text-primary-foreground" />
                  </div>
                  {/* <div className="absolute -top-1 -right-1 w-5 h-5 bg-green-500 rounded-full border-2 border-background animate-pulse"></div> */}
                </div>
                <div className="text-left">
                  <h1 className="font-bold text-2xl">Magnus Stock</h1>
                  <p className="text-xs text-muted-foreground">Sistema de Estoque</p>
                </div>
              </motion.div>

              <div>
                <CardTitle className="text-2xl">Bem-vindo de volta</CardTitle>
                <CardDescription className="mt-2">
                  Faça login para acessar o sistema de gerenciamento de estoque
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              {/* Erro */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <Alert className="border-destructive/20 bg-destructive/10">
                    <AlertDescription className="text-destructive">
                      {error}
                    </AlertDescription>
                  </Alert>
                </motion.div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Email */}
                <motion.div
                  className="space-y-2"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 }}
                >
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                    <Input
                      id="email-address"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                    // disabled={isLoading}
                    />
                  </div>
                </motion.div>

                {/* Senha */}
                <motion.div
                  className="space-y-2"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 }}
                >
                  <Label htmlFor="password">Senha</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10 pr-10"
                      disabled={isLoggingIn}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                      disabled={isLoggingIn}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      )}
                    </Button>
                  </div>
                </motion.div>

                {/* Opções */}
                <motion.div
                  className="flex items-center justify-between"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="remember"
                      checked={rememberMe}
                      onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                      disabled={isLoggingIn}
                    />
                    <Label htmlFor="remember" className="text-sm cursor-pointer">
                      Lembrar de mim
                    </Label>
                  </div>
                </motion.div>

                {/* Botão de Login */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                >
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isLoggingIn}
                  >
                    {isLoggingIn ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin"></div>
                        Autenticando...
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        Entrar no Sistema
                        <ArrowRight className="h-4 w-4" />
                      </div>
                    )}
                  </Button>
                </motion.div>
              </form>
            </CardContent>
          </Card>

          {/* Footer */}
          <motion.div
            className="text-center mt-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
          >
            <p className="text-xs text-muted-foreground">
              © 2025 Magnus Stock.
            </p>
          </motion.div>
        </motion.div>
      </div>
    </>
  );
}
