export function createMarcosLanchesTenant() {
  const burgerMods = [
    { name: 'Sem salada', price: 0 },
    { name: 'Sem cebola', price: 0 },
    { name: 'Molho da casa à parte', price: 0 }
  ];

  const artesanalMods = [
    { name: 'Ponto: Ao ponto', price: 0 },
    { name: 'Ponto: Bem passado', price: 0 },
    { name: 'Sem salada', price: 0 },
    { name: 'Sem cebola', price: 0 },
    { name: 'Molho da casa à parte', price: 0 }
  ];

  const batataMods = [
    { name: 'Acréscimo de Cheddar e Bacon', price: 5.00 },
    { name: 'Molho da casa à parte', price: 0 }
  ];

  const sucoMods = [
    { name: 'Ao leite', price: 2.00 },
    { name: 'Pouco açúcar', price: 0 },
    { name: 'Sem açúcar', price: 0 },
    { name: 'Sem gelo', price: 0 }
  ];

  return {
    id: 'tenant_marcos_lanches',
    slug: 'marcos-lanches',
    name: 'Marcos Lanches',
    type: 'Hamburgueria, Pastelaria & Petiscaria',
    tagline: 'Artesanais, pastéis quentinhos, petiscos e cerveja gelada direto na sua mesa',
    accentColor: '#b91c1c',
    accentDark: '#991b1b',
    logoEmoji: '🍔',
    plan: 'PRO',
    active: true,
    serviceFeePercent: 0,
    requireTablePin: false,
    tableCount: 15,
    orderCounter: 100,
    categories: [
      { id: 'ml_artesanais', name: 'Especiais Artesanais', icon: '🍔' },
      { id: 'ml_hamburgueres', name: 'Hambúrgueres', icon: '🥪' },
      { id: 'ml_pasteis', name: 'Pastéis', icon: '🥟' },
      { id: 'ml_batatas', name: 'Batatas', icon: '🍟' },
      { id: 'ml_petiscos', name: 'Petiscos', icon: '🍤' },
      { id: 'ml_sucos', name: 'Sucos', icon: '🧃' },
      { id: 'ml_refris', name: 'Refrigerantes', icon: '🥤' },
      { id: 'ml_cervejas', name: 'Cervejas & Cachaça', icon: '🍺' },
      { id: 'ml_torres_baldes', name: 'Torres & Baldes', icon: '🍻' }
    ],
    products: [
      // --- ESPECIAIS ARTESANAIS ---
      {
        id: 'ml_xburg2',
        categoryId: 'ml_artesanais',
        name: 'X-Burg 2',
        description: 'Pão de brioche, 120g de carne artesanal, queijo mussarela, salada e molho da casa.',
        price: 14.00,
        prepMinutes: 15,
        station: 'cozinha',
        available: true,
        emoji: '🍔',
        modifiers: artesanalMods
      },
      {
        id: 'ml_xbacon2',
        categoryId: 'ml_artesanais',
        name: 'X-Bacon 2',
        description: 'Pão de brioche, 120g de carne artesanal, bacon em tiras, queijo, salada e molho da casa.',
        price: 19.00,
        prepMinutes: 15,
        station: 'cozinha',
        available: true,
        emoji: '🥓',
        modifiers: artesanalMods
      },
      {
        id: 'ml_xfrango',
        categoryId: 'ml_artesanais',
        name: 'X-Frango',
        description: 'Pão de brioche, 120g de carne artesanal, frango, queijo, salada e molho da casa.',
        price: 19.00,
        prepMinutes: 15,
        station: 'cozinha',
        available: true,
        emoji: '🍗',
        modifiers: artesanalMods
      },
      {
        id: 'ml_xcheddar',
        categoryId: 'ml_artesanais',
        name: 'X-Cheddar',
        description: 'Pão de brioche, 120g de carne artesanal, bacon, cheddar, salada e molho da casa.',
        price: 20.00,
        prepMinutes: 16,
        station: 'cozinha',
        available: true,
        emoji: '🧀',
        modifiers: artesanalMods
      },
      {
        id: 'ml_xcalabresa',
        categoryId: 'ml_artesanais',
        name: 'X-Calabresa',
        description: 'Pão de brioche, 120g de carne artesanal, queijo mussarela, calabresa, salada e molho da casa.',
        price: 20.00,
        prepMinutes: 16,
        station: 'cozinha',
        available: true,
        emoji: '🌭',
        modifiers: artesanalMods
      },
      {
        id: 'ml_nordestino_art',
        categoryId: 'ml_artesanais',
        name: 'Nordestino (Artesanal)',
        description: 'Pão de brioche, 120g de carne artesanal, carne de sol desfiada, queijo coalho, cebola roxa, salada e molho da casa.',
        price: 22.00,
        prepMinutes: 18,
        station: 'cozinha',
        available: true,
        emoji: '🌵',
        modifiers: artesanalMods
      },
      {
        id: 'ml_frangocheddar_art',
        categoryId: 'ml_artesanais',
        name: 'Frango-Cheddar',
        description: 'Pão de brioche, 120g de carne artesanal, frango, mussarela, cheddar, salada e molho da casa.',
        price: 20.00,
        prepMinutes: 16,
        station: 'cozinha',
        available: true,
        emoji: '🍔',
        modifiers: artesanalMods
      },
      {
        id: 'ml_marcos_lanches',
        categoryId: 'ml_artesanais',
        name: 'Marcos Lanches (Especial da Casa)',
        description: 'Pão de brioche, 120g de carne artesanal, salsicha, ovo, queijo, bacon, salada e molho da casa.',
        price: 24.00,
        prepMinutes: 18,
        station: 'cozinha',
        available: true,
        emoji: '⭐',
        modifiers: artesanalMods
      },
      {
        id: 'ml_duplox',
        categoryId: 'ml_artesanais',
        name: 'Duplo-X',
        description: 'Duas carnes artesanais (120g cada), ovo, frango, cheddar, salada e molho da casa.',
        price: 29.99,
        prepMinutes: 20,
        station: 'cozinha',
        available: true,
        emoji: '🔥',
        modifiers: artesanalMods
      },

      // --- HAMBÚRGUERES (TRADICIONAIS) ---
      {
        id: 'ml_xburger',
        categoryId: 'ml_hamburgueres',
        name: 'X-Burger',
        description: 'Pão de batata, hambúrguer industrial e queijo mussarela.',
        price: 8.00,
        prepMinutes: 10,
        station: 'cozinha',
        available: true,
        emoji: '🍔',
        modifiers: burgerMods
      },
      {
        id: 'ml_bauru',
        categoryId: 'ml_hamburgueres',
        name: 'Bauru',
        description: 'Pão de batata, hambúrguer industrial, ovos, queijo, presunto e salada.',
        price: 10.00,
        prepMinutes: 12,
        station: 'cozinha',
        available: true,
        emoji: '🥪',
        modifiers: burgerMods
      },
      {
        id: 'ml_xbacon',
        categoryId: 'ml_hamburgueres',
        name: 'X-Bacon',
        description: 'Pão de batata, bacon, hambúrguer industrial, queijo e salada.',
        price: 10.00,
        prepMinutes: 12,
        station: 'cozinha',
        available: true,
        emoji: '🥓',
        modifiers: burgerMods
      },
      {
        id: 'ml_xbagunca',
        categoryId: 'ml_hamburgueres',
        name: 'X-Bagunça',
        description: 'Pão de batata, hambúrguer industrial, queijo, salsicha, bacon, ovos e salada.',
        price: 13.00,
        prepMinutes: 14,
        station: 'cozinha',
        available: true,
        emoji: '🍔',
        modifiers: burgerMods
      },
      {
        id: 'ml_xtudo',
        categoryId: 'ml_hamburgueres',
        name: 'X-Tudo',
        description: 'Pão de batata, hambúrguer industrial, queijo, frango, salsicha, bacon, ovos e salada.',
        price: 15.00,
        prepMinutes: 15,
        station: 'cozinha',
        available: true,
        emoji: '👑',
        modifiers: burgerMods
      },

      // --- PASTÉIS ---
      {
        id: 'ml_pastel_carnesol',
        categoryId: 'ml_pasteis',
        name: 'Pastel Carne de Sol',
        description: 'Carne de sol e queijo mussarela.',
        price: 12.00,
        prepMinutes: 10,
        station: 'cozinha',
        available: true,
        emoji: '🥟',
        modifiers: [{ name: 'Molho de pimenta à parte', price: 0 }]
      },
      {
        id: 'ml_pastel_nordestino',
        categoryId: 'ml_pasteis',
        name: 'Pastel Nordestino',
        description: 'Carne de sol, queijo mussarela, queijo coalho e cebola.',
        price: 14.00,
        prepMinutes: 10,
        station: 'cozinha',
        available: true,
        emoji: '🥟',
        modifiers: [{ name: 'Sem cebola', price: 0 }, { name: 'Molho de pimenta à parte', price: 0 }]
      },
      {
        id: 'ml_pastel_queijo',
        categoryId: 'ml_pasteis',
        name: 'Pastel de Queijo',
        description: 'Queijo mussarela derretido na massa crocante.',
        price: 10.00,
        prepMinutes: 8,
        station: 'cozinha',
        available: true,
        emoji: '🧀',
        modifiers: []
      },
      {
        id: 'ml_pastel_pizza',
        categoryId: 'ml_pasteis',
        name: 'Pastel de Pizza',
        description: 'Queijo mussarela, presunto e orégano.',
        price: 10.00,
        prepMinutes: 8,
        station: 'cozinha',
        available: true,
        emoji: '🍕',
        modifiers: [{ name: 'Sem orégano', price: 0 }]
      },
      {
        id: 'ml_pastel_frango',
        categoryId: 'ml_pasteis',
        name: 'Pastel de Frango',
        description: 'Frango temperado com queijo mussarela.',
        price: 10.00,
        prepMinutes: 9,
        station: 'cozinha',
        available: true,
        emoji: '🥟',
        modifiers: []
      },
      {
        id: 'ml_pastel_frango_cheddar',
        categoryId: 'ml_pasteis',
        name: 'Pastel Frango Cheddar / Catupiry',
        description: 'Frango temperado com catupiry ou cheddar cremoso.',
        price: 12.00,
        prepMinutes: 10,
        station: 'cozinha',
        available: true,
        emoji: '🥟',
        modifiers: [
          { name: 'Recheio: Com Cheddar', price: 0 },
          { name: 'Recheio: Com Catupiry', price: 0 }
        ]
      },

      // --- BATATAS ---
      {
        id: 'ml_batata_m',
        categoryId: 'ml_batatas',
        name: 'Batata Média',
        description: 'Porção média de batata frita sequinha e crocante. Opção de acréscimo de Cheddar e Bacon.',
        price: 10.00,
        prepMinutes: 10,
        station: 'cozinha',
        available: true,
        emoji: '🍟',
        modifiers: batataMods
      },
      {
        id: 'ml_batata_g',
        categoryId: 'ml_batatas',
        name: 'Batata Grande',
        description: 'Porção grande de batata frita crocante. Opção de acréscimo de Cheddar e Bacon.',
        price: 15.00,
        prepMinutes: 12,
        station: 'cozinha',
        available: true,
        emoji: '🍟',
        modifiers: batataMods
      },

      // --- PETISCOS ---
      {
        id: 'ml_petisco_camarao',
        categoryId: 'ml_petiscos',
        name: 'Camarão Alho e Óleo',
        description: 'Camarão salteado no alho e óleo, batata frita e salada.',
        price: 45.00,
        prepMinutes: 20,
        station: 'cozinha',
        available: true,
        emoji: '🍤',
        modifiers: [{ name: 'Com limão extra', price: 0 }, { name: 'Sem salada', price: 0 }]
      },
      {
        id: 'ml_petisco_carnesol',
        categoryId: 'ml_petiscos',
        name: 'Carne de Sol (Petisco)',
        description: 'Carne de sol na chapa, batata frita e salada.',
        price: 40.00,
        prepMinutes: 20,
        station: 'cozinha',
        available: true,
        emoji: '🥩',
        modifiers: [{ name: 'Sem cebola', price: 0 }, { name: 'Sem salada', price: 0 }]
      },
      {
        id: 'ml_petisco_frango',
        categoryId: 'ml_petiscos',
        name: 'Filé de Frango (Petisco)',
        description: 'Filé de frango acebolado, batata frita e salada.',
        price: 35.00,
        prepMinutes: 18,
        station: 'cozinha',
        available: true,
        emoji: '🍗',
        modifiers: [{ name: 'Sem salada', price: 0 }]
      },
      {
        id: 'ml_petisco_calabresa',
        categoryId: 'ml_petiscos',
        name: 'Calabresa Acebolada (Petisco)',
        description: 'Calabresa acebolada, batata frita e salada.',
        price: 30.00,
        prepMinutes: 16,
        station: 'cozinha',
        available: true,
        emoji: '🥓',
        modifiers: [{ name: 'Sem cebola', price: 0 }, { name: 'Sem salada', price: 0 }]
      },

      // --- SUCOS ---
      {
        id: 'ml_suco_graviola',
        categoryId: 'ml_sucos',
        name: 'Suco de Graviola',
        description: 'Suco natural de graviola. Ao leite com acréscimo de R$ 2,00.',
        price: 8.00,
        prepMinutes: 4,
        station: 'bar',
        available: true,
        emoji: '🧃',
        modifiers: sucoMods
      },
      {
        id: 'ml_suco_maracuja',
        categoryId: 'ml_sucos',
        name: 'Suco de Maracujá',
        description: 'Suco natural de maracujá. Ao leite com acréscimo de R$ 2,00.',
        price: 8.00,
        prepMinutes: 4,
        station: 'bar',
        available: true,
        emoji: '🍹',
        modifiers: sucoMods
      },
      {
        id: 'ml_suco_caja',
        categoryId: 'ml_sucos',
        name: 'Suco de Cajá',
        description: 'Suco natural de cajá. Ao leite com acréscimo de R$ 2,00.',
        price: 8.00,
        prepMinutes: 4,
        station: 'bar',
        available: true,
        emoji: '🥭',
        modifiers: sucoMods
      },
      {
        id: 'ml_suco_uva',
        categoryId: 'ml_sucos',
        name: 'Suco de Uva',
        description: 'Suco natural de uva. Ao leite com acréscimo de R$ 2,00.',
        price: 8.00,
        prepMinutes: 4,
        station: 'bar',
        available: true,
        emoji: '🍇',
        modifiers: sucoMods
      },

      // --- REFRIGERANTES ---
      {
        id: 'ml_refri_lata',
        categoryId: 'ml_refris',
        name: 'Refrigerante Lata 350ml',
        description: 'Coca-Cola, Guaraná, Pepsi, Fanta Laranja, Fanta Uva, Coca Zero ou Sprite.',
        price: 5.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🥤',
        modifiers: [
          { name: 'Coca-Cola', price: 0 },
          { name: 'Coca Zero', price: 0 },
          { name: 'Guaraná', price: 0 },
          { name: 'Pepsi', price: 0 },
          { name: 'Fanta Laranja', price: 0 },
          { name: 'Fanta Uva', price: 0 },
          { name: 'Sprite', price: 0 },
          { name: 'Copo com gelo e limão', price: 0 }
        ]
      },
      {
        id: 'ml_refri_1l_gp',
        categoryId: 'ml_refris',
        name: 'Refrigerante 1 Litro (Guaraná / Pepsi)',
        description: 'Garrafa 1 Litro bem gelada para compartilhar na mesa.',
        price: 8.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🍾',
        modifiers: [
          { name: 'Guaraná 1L', price: 0 },
          { name: 'Pepsi 1L', price: 0 },
          { name: 'Trazer copos com gelo', price: 0 }
        ]
      },
      {
        id: 'ml_coca_1l',
        categoryId: 'ml_refris',
        name: 'Coca-Cola 1 Litro',
        description: 'Coca-Cola 1 Litro bem gelada.',
        price: 10.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🥤',
        modifiers: [{ name: 'Trazer copos com gelo e limão', price: 0 }]
      },
      {
        id: 'ml_refri_2l_gpf',
        categoryId: 'ml_refris',
        name: 'Refrigerante 2 Litros (Guaraná / Pepsi / Fanta)',
        description: 'Garrafa 2 Litros gelada para a mesa.',
        price: 12.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🍾',
        modifiers: [
          { name: 'Guaraná 2L', price: 0 },
          { name: 'Pepsi 2L', price: 0 },
          { name: 'Fanta 2L', price: 0 },
          { name: 'Trazer copos com gelo', price: 0 }
        ]
      },
      {
        id: 'ml_coca_2l',
        categoryId: 'ml_refris',
        name: 'Coca-Cola 2 Litros',
        description: 'Coca-Cola 2 Litros trincando de gelada.',
        price: 15.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🥤',
        modifiers: [{ name: 'Trazer copos com gelo e limão', price: 0 }]
      },

      // --- CERVEJAS & CACHAÇA ---
      {
        id: 'ml_cerv_itaipava',
        categoryId: 'ml_cervejas',
        name: 'Itaipava',
        description: 'Cerveja Itaipava bem gelada.',
        price: 4.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🍺',
        modifiers: [{ name: 'Trazer copos', price: 0 }]
      },
      {
        id: 'ml_cerv_devassa_amstel',
        categoryId: 'ml_cervejas',
        name: 'Devassa / Amstel',
        description: 'Escolha entre Devassa ou Amstel trincando.',
        price: 5.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🍺',
        modifiers: [
          { name: 'Devassa', price: 0 },
          { name: 'Amstel', price: 0 },
          { name: 'Trazer copos', price: 0 }
        ]
      },
      {
        id: 'ml_long_bud',
        categoryId: 'ml_cervejas',
        name: 'Long Neck Budweiser',
        description: 'Budweiser Long Neck bem gelada.',
        price: 8.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🍾',
        modifiers: [{ name: 'Com copo', price: 0 }]
      },
      {
        id: 'ml_long_premium',
        categoryId: 'ml_cervejas',
        name: 'Long Neck (Heineken / Stella / Corona)',
        description: 'Escolha sua Long Neck gelada: Heineken, Stella ou Corona.',
        price: 9.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🍾',
        modifiers: [
          { name: 'Heineken', price: 0 },
          { name: 'Stella Artois', price: 0 },
          { name: 'Corona (com limão)', price: 0 }
        ]
      },
      {
        id: 'ml_cachaca_pitu',
        categoryId: 'ml_cervejas',
        name: 'Cachaça Pitú',
        description: 'Cachaça Pitú servida na mesa.',
        price: 8.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🥃',
        modifiers: [{ name: 'Com limão e sal', price: 0 }]
      },
      {
        id: 'ml_cachaca_matuta',
        categoryId: 'ml_cervejas',
        name: 'Cachaça Matuta',
        description: 'Cachaça Matuta servida na mesa.',
        price: 16.00,
        prepMinutes: 2,
        station: 'bar',
        available: true,
        emoji: '🥃',
        modifiers: [{ name: 'Com limão', price: 0 }]
      },

      // --- TORRES & BALDES ---
      {
        id: 'ml_torre_devassa',
        categoryId: 'ml_torres_baldes',
        name: 'Torre Devassa 2 Litros',
        description: 'Torre de 2 Litros de Devassa super gelada para a mesa.',
        price: 29.99,
        prepMinutes: 4,
        station: 'bar',
        available: true,
        emoji: '🗼',
        modifiers: [{ name: 'Trazer 4 copos', price: 0 }]
      },
      {
        id: 'ml_torre_bud',
        categoryId: 'ml_torres_baldes',
        name: 'Torre Budweiser 2 Litros',
        description: 'Torre de 2 Litros de Budweiser super gelada para a mesa.',
        price: 34.99,
        prepMinutes: 4,
        station: 'bar',
        available: true,
        emoji: '🗼',
        modifiers: [{ name: 'Trazer 4 copos', price: 0 }]
      },
      {
        id: 'ml_balde_devassa',
        categoryId: 'ml_torres_baldes',
        name: 'Balde Devassa',
        description: 'Balde com gelo e cervejas Devassa trincando.',
        price: 30.00,
        prepMinutes: 3,
        station: 'bar',
        available: true,
        emoji: '🍻',
        modifiers: [{ name: 'Trazer copos extras', price: 0 }]
      },
      {
        id: 'ml_balde_bud',
        categoryId: 'ml_torres_baldes',
        name: 'Balde Budweiser',
        description: 'Balde com gelo e cervejas Budweiser trincando.',
        price: 45.00,
        prepMinutes: 3,
        station: 'bar',
        available: true,
        emoji: '🍻',
        modifiers: [{ name: 'Trazer copos extras', price: 0 }]
      },
      {
        id: 'ml_balde_stella',
        categoryId: 'ml_torres_baldes',
        name: 'Balde Stella Artois',
        description: 'Balde com gelo e cervejas Stella Artois trincando.',
        price: 50.00,
        prepMinutes: 3,
        station: 'bar',
        available: true,
        emoji: '🍻',
        modifiers: [{ name: 'Trazer copos extras', price: 0 }]
      },
      {
        id: 'ml_balde_heineken',
        categoryId: 'ml_torres_baldes',
        name: 'Balde Heineken',
        description: 'Balde com gelo e cervejas Heineken trincando.',
        price: 50.00,
        prepMinutes: 3,
        station: 'bar',
        available: true,
        emoji: '🍻',
        modifiers: [{ name: 'Trazer copos extras', price: 0 }]
      }
    ],
    tables: Array.from({ length: 15 }, (_, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      return {
        number: num,
        label: `Mesa ${num}`,
        pin: String(4000 + ((idx + 1) * 419) % 5999),
        sessionId: null,
        openedAt: null
      };
    }),
    orders: [],
    alerts: [],
    closedSessions: []
  };
}
