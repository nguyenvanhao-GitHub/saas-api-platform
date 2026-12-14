FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY SaasBilling.Api/SaasBilling.Api.csproj SaasBilling.Api/
RUN dotnet restore SaasBilling.Api/SaasBilling.Api.csproj
COPY SaasBilling.Api/ SaasBilling.Api/
RUN dotnet publish SaasBilling.Api/SaasBilling.Api.csproj -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:5050
COPY --from=build /app/publish .
EXPOSE 5050
ENTRYPOINT ["dotnet", "SaasBilling.Api.dll"]
