import type {NextConfig} from 'next';
import path from 'node:path';
import withSerwistInit from '@serwist/next';

const revision=process.env.GITHUB_SHA||String(Date.now());

const withSerwist=withSerwistInit({
  swSrc:'app/sw.ts',
  swDest:'public/sw.js',
  disable:process.env.NODE_ENV==='development'&&process.env.FIELDSPAN_SW!=='1',
  additionalPrecacheEntries:[
    {url:'/offline',revision},
    {url:'/',revision},
    {url:'/timesheets',revision},
    {url:'/timesheets/new',revision},
    {url:'/safety',revision},
    {url:'/safety/new',revision},
    {url:'/daily-logs',revision},
    {url:'/daily-logs/new',revision},
    {url:'/change-orders',revision},
    {url:'/change-orders/new',revision},
    {url:'/projects',revision},
    {url:'/tasks',revision},
    {url:'/more',revision},
  ],
  reloadOnOnline:false,
});

const config:NextConfig={
  poweredByHeader:false,
  ...(process.env.FIELDSPAN_STANDALONE==='true'?{
    output:'standalone',
    outputFileTracingRoot:path.join(__dirname,'../..'),
  }:{}),
  transpilePackages:['@fieldspan/domain'],
  async rewrites(){
    return [{source:'/api/:path*',destination:(process.env.API_INTERNAL_URL||'http://127.0.0.1:4000')+'/api/:path*'}];
  },
};

export default withSerwist(config);
