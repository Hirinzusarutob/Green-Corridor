
async function start() {
  try {
    // Read and safely normalize the MongoDB environment variable
    const rawMongoUri = process.env.MONGODB_URI || '';
    const mongoUri = rawMongoUri.trim();

    // Safe diagnostic — never print the password or full URI
    console.log('MongoDB URI diagnostic:', {
      exists: Boolean(rawMongoUri),
      length: rawMongoUri.length,
      startsWithSrv: mongoUri.startsWith('mongodb+srv://'),
      startsWithMongo: mongoUri.startsWith('mongodb://'),
      hasWrappingQuotes: /^["']|["']$/.test(mongoUri),
      hasEnvAssignmentPrefix: /^MONGODB_URI\s*=/.test(mongoUri),
      hasWhitespace: /\s/.test(mongoUri)
    });

    if (
      !mongoUri ||
      (!mongoUri.startsWith('mongodb+srv://') &&
       !mongoUri.startsWith('mongodb://')) ||
      /^["']/.test(mongoUri) ||
      /^MONGODB_URI\s*=/.test(mongoUri)
    ) {
      throw new Error(
        'Invalid MONGODB_URI. Check the Render environment variable.'
      );
    }

    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 15000
    });

    console.log('✅ MongoDB Connected');

    await Driver.createIndexes();
    await Emergency.createIndexes();
    await Hospital.createIndexes();

    console.log('✅ Geospatial Indexes Synchronized');

    await initHospitals();

    const staleCleanup = await Emergency.deleteMany({
      createdAt: {
        $lt: new Date(Date.now() - 10 * 60 * 1000)
      }
    });

    if (staleCleanup.deletedCount > 0) {
      console.log(
        `🧹 Cleaned ${staleCleanup.deletedCount} stale emergencies`
      );
    }

    await Driver.updateMany({}, {
      $set: { status: 'offline' }
    });

    console.log('🧹 All drivers reset to offline — ready for fresh connections');

    httpServer.listen(process.env.PORT || 3001, () => {
      console.log(`🚀 Server running on port ${process.env.PORT || 3001}`);
    });

  } catch (err) {
    console.error('❌ Server startup failed:', err.message);
    process.exit(1);
  }
}
